package main

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/exec"
	"time"
)

//go:embed web/*
var files embed.FS

func main() {
	if len(os.Args) > 1 && os.Args[1] == "parse" {
		report, err := analyze(os.Stdin)
		if err != nil {
			json.NewEncoder(os.Stdout).Encode(map[string]string{"error": err.Error()})
			return
		}
		json.NewEncoder(os.Stdout).Encode(report)
		return
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "5173"
	}
	root, _ := fs.Sub(files, "web")
	mux := http.NewServeMux()
	mux.Handle("GET /", http.FileServerFS(root))
	mux.HandleFunc("POST /api/analyze", upload)
	mux.HandleFunc("GET /api/openrating", openRatingStatus())
	addr := "127.0.0.1:" + port
	fmt.Println("StrafeAccuracy running at http://" + addr)
	server := &http.Server{Addr: addr, Handler: http.NewCrossOriginProtection().Handler(mux), ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(server.ListenAndServe())
}

var busy = make(chan struct{}, 1)

func upload(w http.ResponseWriter, r *http.Request) {
	const limit = 450 << 20
	if r.ContentLength > limit || r.ContentLength <= 0 {
		http.Error(w, "Choose a non-empty demo up to 450 MB.", 413)
		return
	}
	select {
	case busy <- struct{}{}:
		defer func() { <-busy }()
	default:
		http.Error(w, "Another demo is being analyzed. Try again when it finishes.", 429)
		return
	}
	// Isolate malformed replay crashes and stop parsing when the tab cancels.
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Minute)
	defer cancel()
	exe, err := os.Executable()
	if err != nil {
		http.Error(w, "Cannot start parser.", 500)
		return
	}
	cmd := exec.CommandContext(ctx, exe, "parse")
	cmd.Stdin = http.MaxBytesReader(w, r.Body, limit)
	out, err := cmd.Output()
	if err != nil || !json.Valid(out) {
		http.Error(w, "Analysis failed. Check that the CS2 demo is complete and supported.", 422)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.Write(out)
}
