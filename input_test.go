package main

import (
	"encoding/hex"
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/msg"
	"testing"
)

func TestReversal(t *testing.T) {
	for _, test := range []struct {
		mid, end uint64
		wait     float64
		expected *Swap
	}{
		{lateral, right, 35, &Swap{"AD", -35, 4}},
		{0, right, 24.5, &Swap{"AD", 24.5, 4}},
		{lateral, left, 10, nil},
		{0, left, 10, nil},
		{0, right, 251, nil},
	} {
		tr := tracker{previous: left}
		if tr.change(test.mid, 1, 4) != nil {
			t.Error("early swap")
		}
		got := tr.change(test.end, 1+test.wait, 4)
		if (got == nil) != (test.expected == nil) || got != nil && *got != *test.expected {
			t.Errorf("%+v => %+v", test, got)
		}
	}
}
func TestDeltaMove(t *testing.T) {
	var d decoder
	b, _ := hex.DecodeString("0a151a0308800492010d0f020a08800410011d0000003f")
	d.decode(&msg.CMsgServerUserCmd{DeltaData: b})
	if d.buttons != left || d.count != 1 || d.moves[0] != (step{left, true, .5}) {
		t.Errorf("bad delta %+v", d)
	}
	b, _ = hex.DecodeString("0a051a010f9701")
	d.decode(&msg.CMsgServerUserCmd{DeltaData: b})
	if d.buttons != 0 || d.count != 0 {
		t.Error("failed reset")
	}
}
func TestSubtickSwap(t *testing.T) {
	p := Player{}
	tick := int32(1)
	c := &msg.CMsgServerUserCmd{CmdNumber: &tick}
	p.command(c, &decoder{buttons: right}, 1)
	tick++
	p.command(c, &decoder{buttons: left, count: 2, moves: [64]step{{left, true, .25}, {right, false, .75}}}, 1)
	if len(p.Swaps) != 1 || p.Swaps[0] != (Swap{"DA", -7.813, 1}) {
		t.Fatal(p.Swaps)
	}
}
