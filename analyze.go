package main

import (
	"bufio"
	"compress/gzip"
	"errors"
	"github.com/axel0806/openrating"
	"github.com/klauspost/compress/zstd"
	demo "github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs"
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/common"
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/events"
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/msg"
	"io"
	"math"
	"sort"
)

type Report struct {
	OpenRatingVersion string
	RatingIssue       string `json:",omitempty"`
	Map               string
	Rounds            int
	Players           []*Player
}
type Player struct {
	OpenRating             *openrating.Splits `json:",omitempty"`
	Name                   string
	Swaps                  []Swap
	Openings, Moving, Hits int
	tracker
	lastCmd, lastRound                         int
	lastShot, openingTick, hurtTick, lastFrame int
	x, y, speed                                float64
}

func (p *Player) command(c *msg.CMsgServerUserCmd, d *decoder, round int) {
	tick := int(c.GetCmdNumber())
	if round != p.lastRound || tick != p.lastCmd+1 {
		p.tracker = tracker{previous: d.buttons & lateral}
	} else {
		record := func(keys uint64, at float64) {
			if s := p.change(keys, at, round); s != nil {
				p.Swaps = append(p.Swaps, *s)
			}
		}
		for _, s := range d.moves[:d.count] {
			if s.button&lateral == 0 || !(s.when >= 0 && s.when <= 1) {
				continue
			}
			next := p.previous &^ s.button
			if s.down {
				next |= s.button
			}
			record(next, (float64(tick)+s.when)*tickMS)
		}
		record(d.buttons, float64(tick+1)*tickMS)
	}
	p.lastCmd = tick
	p.lastRound = round
}
func analyze(src io.Reader) (*Report, error) {
	r := bufio.NewReader(src)
	header, _ := r.Peek(4)
	var raw io.Reader = r
	switch string(header) {
	case "\x28\xb5\x2f\xfd":
		z, err := zstd.NewReader(r, zstd.WithDecoderMaxMemory(512<<20))
		if err != nil {
			return nil, err
		}
		defer z.Close()
		raw = z
	default:
		if len(header) > 1 && header[0] == 31 && header[1] == 139 {
			g, err := gzip.NewReader(r)
			if err != nil {
				return nil, err
			}
			defer g.Close()
			raw = g
		}
	}
	stream := bufio.NewReader(io.LimitReader(raw, 3<<30))
	magic, _ := stream.Peek(8)
	if string(magic) != "PBDEMS2\x00" {
		return nil, errors.New("This file is not a CS2 demo. Choose a .dem, .dem.gz or .dem.zst replay.")
	}
	config := demo.DefaultParserConfig
	config.MsgQueueBufferSize = 0
	parser := demo.NewParserWithConfig(stream, config)
	defer parser.Close()
	rating := collectRating(parser)
	result := &Report{}
	players := map[uint64]*Player{}
	slots := map[int]*common.Player{}
	var commands [64]decoder
	gs := parser.GameState()
	ended := false
	parser.RegisterEventHandler(func(events.RoundEnd) { ended = true })
	parser.RegisterEventHandler(func(events.RoundStart) { ended = false; clear(slots) })
	parser.RegisterEventHandler(func(events.MatchStart) { clear(players); clear(slots) })
	live := func() bool { return !ended && !gs.IsWarmupPeriod() && !gs.IsFreezetimePeriod() }
	parser.RegisterNetMessageHandler(func(h *msg.CDemoFileHeader) { result.Map = h.GetMapName() })
	parser.RegisterEventHandler(func(events.FrameDone) {
		if !live() {
			return
		}
		clear(slots)
		tick := gs.IngameTick()
		for _, pl := range gs.Participants().Playing() {
			if pl.SteamID64 == 0 || pl.IsBot || pl.PlayerPawnEntity() == nil || !pl.IsAlive() {
				continue
			}
			slots[pl.EntityID-1] = pl
			p := players[pl.SteamID64]
			if p == nil {
				p = &Player{Name: pl.Name}
				players[pl.SteamID64] = p
			}
			pos := pl.Position()
			if dt := tick - p.lastFrame; dt > 0 && dt <= 4 {
				p.speed = math.Hypot(pos.X-p.x, pos.Y-p.y) * 64 / float64(dt)
			} else {
				p.speed = 0
			}
			p.x, p.y, p.lastFrame = pos.X, pos.Y, tick
		}
	})
	parser.RegisterNetMessageHandler(func(batch *msg.CSVCMsg_UserCommands) {
		playing := live()
		for _, c := range batch.Commands {
			slot := int(c.GetPlayerSlot())
			if slot < 0 || slot >= len(commands) {
				continue
			}
			d := &commands[slot]
			d.decode(c)
			if pl := slots[slot]; playing && pl != nil {
				players[pl.SteamID64].command(c, d, gs.TotalRoundsPlayed()+1)
			}
		}
	})
	parser.RegisterEventHandler(func(e events.WeaponFire) {
		pl := e.Shooter
		if !live() || pl == nil || e.Weapon == nil || pl.PlayerPawnEntity() == nil {
			return
		}
		p := players[pl.SteamID64]
		if p == nil {
			return
		}
		tick := gs.IngameTick()
		pause := tick - p.lastShot
		p.lastShot = tick
		if pause < 32 || !pl.Flags().OnGround() {
			return
		}
		slot := pl.EntityID - 1
		if slot < 0 || slot >= len(commands) || commands[slot].buttons&(8|16) != 0 {
			return
		}
		switch e.Weapon.Type {
		case common.EqM4A1, common.EqM4A4, common.EqAK47:
			p.Openings++
			p.openingTick = tick
			if tick-p.hurtTick <= 2 {
				p.Hits++
				p.openingTick = 0
			}
			if p.speed > 80 {
				p.Moving++
			}
		}
	})
	parser.RegisterEventHandler(func(e events.PlayerHurt) {
		if e.Attacker == nil || e.Player == nil || e.Attacker.Team == e.Player.Team || e.Weapon == nil {
			return
		}
		switch e.Weapon.Type {
		case common.EqM4A1, common.EqM4A4, common.EqAK47:
			p := players[e.Attacker.SteamID64]
			if p != nil {
				p.hurtTick = gs.IngameTick()
			}
			if p != nil && p.openingTick > 0 && gs.IngameTick()-p.openingTick <= 2 {
				p.Hits++
				p.openingTick = 0
			}
		}
	})
	if err := parser.ParseToEnd(); err != nil {
		return nil, errors.New("Could not read the entire demo. Check that the download is complete.")
	}
	result.Rounds = gs.TotalRoundsPlayed()
	rating.apply(result, players)
	for _, p := range players {
		if len(p.Swaps) > 0 {
			result.Players = append(result.Players, p)
		}
	}
	if len(result.Players) == 0 {
		return nil, errors.New("No A/D swaps found. Use a FACEIT or tournament CS2 demo with recorded player commands.")
	}
	sort.Slice(result.Players, func(i, j int) bool { return len(result.Players[i].Swaps) > len(result.Players[j].Swaps) })
	return result, nil
}
