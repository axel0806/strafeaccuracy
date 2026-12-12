package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"regexp"
	"sync"
	"time"

	"github.com/axel0806/openrating"
)

const latestRelease = "https://api.github.com/repos/axel0806/openrating/releases/latest"

type releaseStatus struct {
	Installed string `json:"installed"`
	Latest    string `json:"latest,omitempty"`
	Offline   bool   `json:"offline,omitempty"`
}

var stableTag = regexp.MustCompile(`^v[0-9]+\.[0-9]+\.[0-9]+$`)

// Check only the public release metadata, once per server process. Analysis
// never waits for GitHub, and the CLI never makes a release request.
func releaseHandler(client *http.Client, offline bool) http.HandlerFunc {
	status := sync.OnceValue(func() releaseStatus {
		s := releaseStatus{Installed: openrating.Version, Offline: offline}
		if offline {
			return s
		}
		resp, err := client.Get(latestRelease)
		if err != nil {
			return s
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return s
		}
		var data struct {
			Tag               string `json:"tag_name"`
			Draft, Prerelease bool
		}
		if json.NewDecoder(io.LimitReader(resp.Body, 128<<10)).Decode(&data) == nil && !data.Draft && !data.Prerelease && stableTag.MatchString(data.Tag) {
			s.Latest = data.Tag[1:]
		}
		return s
	})
	return func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(status())
	}
}

func openRatingStatus() http.HandlerFunc {
	return releaseHandler(&http.Client{Timeout: 4 * time.Second}, os.Getenv("STRAFEACCURACY_OFFLINE") == "1")
}
