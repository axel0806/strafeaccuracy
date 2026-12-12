package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/axel0806/openrating"
)

type roundTrip func(*http.Request) (*http.Response, error)

func (fn roundTrip) RoundTrip(req *http.Request) (*http.Response, error) { return fn(req) }

func TestOpenRatingRelease(t *testing.T) {
	for _, tc := range []struct {
		name, body string
		code       int
		offline    bool
		latest     string
	}{
		{"current", `{"tag_name":"v1.0.0"}`, 200, false, "1.0.0"},
		{"new", `{"tag_name":"v1.1.0"}`, 200, false, "1.1.0"},
		{"draft", `{"tag_name":"v2.0.0","draft":true}`, 200, false, ""},
		{"preview", `{"tag_name":"v2.0.0","prerelease":true}`, 200, false, ""},
		{"bad tag", `{"tag_name":"v2.0.0-rc"}`, 200, false, ""},
		{"invalid", `{`, 200, false, ""},
		{"limited", `{}`, 403, false, ""},
		{"offline", "", 0, true, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			c := &http.Client{Transport: roundTrip(func(req *http.Request) (*http.Response, error) {
				calls++
				if req.URL.String() != latestRelease || req.Method != "GET" || req.Body != nil || req.Header.Get("Cookie") != "" {
					t.Fatal("unexpected data sent to GitHub")
				}
				return &http.Response{StatusCode: tc.code, Body: io.NopCloser(strings.NewReader(tc.body))}, nil
			})}
			check := releaseHandler(c, tc.offline)
			for range 2 {
				rec := httptest.NewRecorder()
				request := httptest.NewRequest("GET", "/api/openrating?demo=private", nil)
				request.Header.Set("Cookie", "private")
				check(rec, request)
				var s releaseStatus
				if err := json.Unmarshal(rec.Body.Bytes(), &s); err != nil || s != (releaseStatus{"1.0.0", tc.latest, tc.offline}) {
					t.Fatalf("status %v, error %v", s, err)
				}
			}
			if (tc.offline && calls != 0) || (!tc.offline && calls != 1) {
				t.Fatalf("unexpected requests %d", calls)
			}
		})
	}
}

func TestMatchImpact(t *testing.T) {
	r := &openrating.Round{Teams: map[string]map[string]int{
		"t":  {"1": 4000, "2": 4000, "3": 4000, "4": 4000, "5": 4000},
		"ct": {"6": 4000, "7": 4000, "8": 4000, "9": 4000, "10": 4000}},
		Winner: "t", End: 1000, Events: []openrating.Death{{Tick: 100, Killer: "1", Victim: "6"}}}
	m := ratingMatch{rounds: []*openrating.Round{r}}
	players := map[uint64]*Player{1: {Name: "same"}, 6: {Name: "same"}}
	report := Report{Rounds: 1, Map: "de_mirage"}
	m.apply(&report, players)
	if report.RatingIssue != "" || report.OpenRatingVersion != "1.0.0" || players[1].OpenRating.T.Swing <= 0 || players[6].OpenRating.CT.KAST != 0 {
		t.Fatal(report)
	}
	delete(r.Teams["ct"], "7")
	other := &Player{Name: "missing", Swaps: []Swap{{"AD", 4, 1}}}
	m.apply(&report, map[uint64]*Player{1: other})
	if report.RatingIssue == "" || other.OpenRating != nil || len(other.Swaps) != 1 {
		t.Fatal("incomplete lineup must retain movement only")
	}
}
