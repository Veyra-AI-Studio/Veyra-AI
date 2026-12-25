// Veyra Local standalone launcher. Standard library only.
package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

//go:embed www
var assets embed.FS
var version = "development"

const address = "127.0.0.1:47831"
const url = "http://" + address + "/"

func handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		if r.Host != address || (r.Method != "GET" && r.Method != "HEAD") {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}
		if r.Header.Get("Sec-Fetch-Site") == "cross-site" && r.Header.Get("Sec-Fetch-Mode") != "navigate" {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}
		p := strings.TrimPrefix(r.URL.EscapedPath(), "/")
		switch p {
		case "":
			p = "index.html"
		case "api/config", "api/billing":
			p += ".json"
		}
		if !fs.ValidPath(p) || strings.ContainsAny(p, "%\\") {
			http.NotFound(w, r)
			return
		}
		f, err := assets.Open("www/" + p)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()
		info, err := f.Stat()
		if err != nil || info.IsDir() {
			http.NotFound(w, r)
			return
		}
		// Embedded files support seeking; ServeContent handles conditional/range requests.
		seeker, ok := f.(interface {
			Read([]byte) (int, error)
			Seek(int64, int) (int64, error)
		})
		if !ok {
			http.Error(w, "Asset unavailable", 500)
			return
		}
		if typ := mime.TypeByExtension(filepath.Ext(p)); typ != "" {
			w.Header().Set("Content-Type", typ)
		}
		if strings.HasSuffix(p, ".wasm") {
			w.Header().Set("Content-Type", "application/wasm")
		}
		if strings.HasSuffix(p, ".mjs") || strings.HasSuffix(p, ".js") {
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		}
		http.ServeContent(w, r, filepath.Base(p), time.Time{}, seeker)
	})
}

func main() {
	if len(os.Args) == 2 && os.Args[1] == "--version" {
		fmt.Println("Veyra Local " + version)
		return
	}
	if len(os.Args) > 2 || (len(os.Args) == 2 && os.Args[1] != "--no-open") {
		log.Fatal("Usage: Veyra-Local [--version|--no-open]")
	}
	// Confirm the embedded configuration is a local guest, never a privileged account.
	var conf struct {
		Scope        string
		Admin, Cloud bool
	}
	data, err := assets.ReadFile("www/api/config.json")
	if err != nil || json.Unmarshal(data, &conf) != nil || conf.Scope != "local" || conf.Admin || conf.Cloud {
		log.Fatal("Invalid local configuration.")
	}
	listener, err := net.Listen("tcp4", address)
	if err != nil {
		log.Fatal("Veyra Local could not start on port 47831. Close any running Veyra Local window and retry.")
	}
	defer listener.Close()
	server := &http.Server{Handler: handler(), ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 16 << 10}
	fmt.Printf("Veyra Local %s\n%s\nKeep this window open. Press Ctrl+C to stop.\n", version, url)
	if len(os.Args) == 1 {
		var cmd *exec.Cmd
		if runtime.GOOS == "windows" {
			root := os.Getenv("SystemRoot")
			if root != "" {
				cmd = exec.Command(filepath.Join(root, "explorer.exe"), url)
			}
		} else if runtime.GOOS == "darwin" {
			cmd = exec.Command("open", url)
		} else {
			cmd = exec.Command("xdg-open", url)
		}
		if cmd != nil {
			if err := cmd.Start(); err != nil {
				fmt.Println("Open " + url + " in your browser.")
			} else {
				go cmd.Wait()
			}
		} else {
			fmt.Println("Open " + url + " in your browser.")
		}
	}
	if err := server.Serve(listener); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
