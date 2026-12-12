package main

import (
	"strconv"

	"github.com/axel0806/openrating"
	demo "github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs"
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/common"
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/events"
)

// Collect only the events the scoring model needs. Steam IDs are internal
// join keys. Player names can change and need not be unique.
type ratingMatch struct {
	rounds           []*openrating.Round
	current          *openrating.Round
	damage           map[string]map[string]int
	taken            map[string]int
	hasKit, defusing bool
}

func playerID(p *common.Player) string {
	if p == nil || p.SteamID64 == 0 || p.IsBot {
		return ""
	}
	return strconv.FormatUint(p.SteamID64, 10)
}

func teamName(t common.Team) string {
	switch t {
	case common.TeamTerrorists:
		return "t"
	case common.TeamCounterTerrorists:
		return "ct"
	}
	return ""
}

func collectRating(parser demo.Parser) *ratingMatch {
	m := &ratingMatch{}
	gs := parser.GameState()
	parser.RegisterEventHandler(func(events.MatchStart) { *m = ratingMatch{} })
	parser.RegisterEventHandler(func(events.RoundStart) { m.current = nil })
	parser.RegisterEventHandler(func(events.RoundEndOfficial) { m.current = nil })
	parser.RegisterEventHandler(func(events.RoundFreezetimeEnd) {
		if gs.IsWarmupPeriod() {
			return
		}
		r := &openrating.Round{Teams: map[string]map[string]int{"t": {}, "ct": {}}, Dealt: map[string]int{}}
		for _, p := range gs.Participants().Playing() {
			id, s := playerID(p), teamName(p.Team)
			if id != "" && s != "" {
				r.Teams[s][id] = p.EquipmentValueCurrent()
			}
		}
		m.current = r
		m.damage = map[string]map[string]int{}
		m.taken = map[string]int{}
		m.hasKit, m.defusing = false, false
	})
	parser.RegisterEventHandler(func(e events.RoundEnd) {
		r := m.current
		if r == nil || r.End != 0 || teamName(e.Winner) == "" {
			return
		}
		r.Winner = teamName(e.Winner)
		r.End = gs.IngameTick()
		// Keep the pointer so exit kills still count toward KAST.
		m.rounds = append(m.rounds, r)
	})
	parser.RegisterEventHandler(func(events.BombPlanted) {
		if m.current != nil && m.current.End == 0 {
			m.current.Plant = gs.IngameTick()
		}
	})
	parser.RegisterEventHandler(func(e events.BombDefused) {
		if m.current != nil && m.current.End == 0 {
			m.current.Defuser = playerID(e.Player)
		}
	})
	// The pre-death frame retains a dropped kit and an interrupted defuse.
	parser.RegisterEventHandler(func(events.FrameDone) {
		if m.current == nil || m.current.Plant == 0 || m.current.End > 0 {
			return
		}
		m.hasKit, m.defusing = false, false
		for _, p := range gs.Participants().Playing() {
			if p.Team == common.TeamCounterTerrorists && p.PlayerPawnEntity() != nil && p.IsAlive() {
				m.hasKit = m.hasKit || p.HasDefuseKit()
				m.defusing = m.defusing || p.IsDefusing
			}
		}
	})
	parser.RegisterEventHandler(func(e events.PlayerHurt) {
		if m.current == nil {
			return
		}
		a, v := playerID(e.Attacker), playerID(e.Player)
		if v == "" {
			return
		}
		damage := max(0, min(e.HealthDamage, 100-m.taken[v]))
		m.taken[v] += damage
		if a == "" || e.Attacker.Team == e.Player.Team || damage == 0 {
			return
		}
		if m.damage[v] == nil {
			m.damage[v] = map[string]int{}
		}
		m.damage[v][a] += damage
		m.current.Dealt[a] += damage
	})
	parser.RegisterEventHandler(func(e events.Kill) {
		if m.current == nil {
			return
		}
		v := playerID(e.Victim)
		if v == "" {
			return
		}
		// Keep the damage map live in case the lethal hurt arrives after the kill.
		if m.damage[v] == nil {
			m.damage[v] = map[string]int{}
		}
		d := openrating.Death{Victim: v, Tick: gs.IngameTick(), Damage: m.damage[v], Kit: m.hasKit, Defusing: m.defusing,
			World: e.Weapon != nil && e.Weapon.Type == common.EqWorld}
		if e.Killer != nil && !d.World {
			if e.Killer.Team == e.Victim.Team {
				d.Friendly = playerID(e.Killer)
			} else {
				d.Killer = playerID(e.Killer)
			}
		}
		if e.AssistedFlash {
			d.Flash = playerID(e.Assister)
		} else {
			d.Assist = playerID(e.Assister)
		}
		m.current.Events = append(m.current.Events, d)
	})
	return m
}

func (m *ratingMatch) apply(report *Report, players map[uint64]*Player) {
	report.OpenRatingVersion = openrating.Version
	if len(m.rounds) != report.Rounds || report.Rounds == 0 {
		report.RatingIssue = "OpenRating needs a complete record of every round."
		return
	}
	rounds := make([]openrating.Round, len(m.rounds))
	for i, r := range m.rounds {
		rounds[i] = *r
	}
	scores, err := openrating.Analyze(report.Map, rounds)
	if err != nil {
		report.RatingIssue = "OpenRating needs a full 5v5 match with ten consistent players."
		return
	}
	for id, p := range players {
		if split, ok := scores[strconv.FormatUint(id, 10)]; ok {
			p.OpenRating = &split
		}
	}
}
