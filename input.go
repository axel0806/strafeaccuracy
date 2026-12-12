package main

import (
	"github.com/markus-wa/demoinfocs-golang/v5/pkg/demoinfocs/msg"
	"google.golang.org/protobuf/encoding/protowire"
	"math"
)

const (
	left    = 512
	right   = 1024
	lateral = left | right
	tickMS  = 1000.0 / 64
)

type Swap struct {
	Direction string
	MS        float64
	Round     int
}
type tracker struct {
	previous uint64
	start    float64
	from     uint64
}

// A reversal must start and finish with one key down. A tap that
// returns to the original direction is not a swap.
func (t *tracker) change(keys uint64, at float64, round int) *Swap {
	keys &= lateral
	old := t.previous
	if keys == old {
		return nil
	}
	t.previous = keys
	if old == left || old == right {
		t.start = at
		t.from = old
	}
	if keys == 0 || keys == lateral {
		return nil
	}
	from := t.from
	t.from = 0
	dt := at - t.start
	if from == 0 || keys == from || dt < 0 || dt > 250 {
		return nil
	}
	if old == lateral {
		dt = -dt
	}
	dir := "AD"
	if from == right {
		dir = "DA"
	}
	return &Swap{dir, math.Round(dt*1000) / 1000, round}
}

// Valve delta messages use wire type 7 for fields reset to default.
// Only read the base command's buttons and fractional move times.
func fields(b []byte, visit func(int, uint64, []byte, bool)) {
	for len(b) > 0 {
		tag, n := protowire.ConsumeVarint(b)
		if n <= 0 {
			return
		}
		b = b[n:]
		var v uint64
		var data []byte
		kind := tag & 7
		switch kind {
		case 0:
			v, n = protowire.ConsumeVarint(b)
		case 2:
			data, n = protowire.ConsumeBytes(b)
		case 5:
			var f uint32
			f, n = protowire.ConsumeFixed32(b)
			v = uint64(f)
		case 7:
			n = 0
		default:
			return
		}
		if n < 0 {
			return
		}
		visit(int(tag>>3), v, data, kind == 7)
		b = b[n:]
	}
}

type step struct {
	button uint64
	down   bool
	when   float64
}
type decoder struct {
	buttons uint64
	moves   [64]step
	count   int
}

func (d *decoder) move(index int, b []byte, reset bool) {
	if index >= len(d.moves) {
		return
	}
	s := &d.moves[index]
	if reset {
		*s = step{}
	}
	fields(b, func(i int, v uint64, _ []byte, _ bool) {
		switch i {
		case 1:
			s.button = v
		case 2:
			s.down = v != 0
		case 3:
			s.when = float64(math.Float32frombits(uint32(v)))
		}
	})
	if index >= d.count {
		d.count = index + 1
	}
}
func (d *decoder) decode(c *msg.CMsgServerUserCmd) {
	delta := len(c.Data) == 0
	data := c.Data
	if delta {
		data = c.DeltaData
	} else {
		*d = decoder{}
	}
	fields(data, func(field int, _ uint64, base []byte, _ bool) {
		if field != 1 {
			return
		}
		fields(base, func(i int, v uint64, part []byte, clear bool) {
			switch i {
			case 3:
				if clear {
					d.buttons = 0
				}
				fields(part, func(n int, val uint64, _ []byte, _ bool) {
					if n == 1 {
						d.buttons = val
					}
				})
			case 18:
				if !delta {
					d.move(d.count, part, true)
					return
				}
				if clear {
					d.count = 0
					return
				}
				// An array delta begins with a length reset and then indexed patches.
				fields(part, func(n int, _ uint64, patch []byte, resize bool) {
					if resize {
						for j := d.count; j < min(n, len(d.moves)); j++ {
							d.moves[j] = step{}
						}
						d.count = min(n, len(d.moves))
						return
					}
					if patch != nil {
						d.move(n, patch, n >= d.count)
					}
				})
			}
		})
	})
}
