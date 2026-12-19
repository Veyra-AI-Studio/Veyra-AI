# Veyra AI 1.3.0

- Open Models → Desktop to choose among five local models from 1.4 to 43 GB. Install Ollama first. Allow your trusted Veyra origin in Ollama if needed. The terminal command can download weights when browser downloads are blocked. Connecting still requires local API access. Check available memory and each model’s license.
- Open Trading for read-only research. Use a Twelve Data key or a simple CSV with Date (YYYY-MM-DD) and Close columns. Set the ticker yourself for CSV files. Pro uses up to 60 observations and Max uses 250. Review /brief, /trend or /risk before sending calculated figures to the selected model. Verify data independently.
- Service status checks 11 public endpoints. Unavailable checks retry from your browser, disclosing your IP to the provider. Reachability does not guarantee access to a particular model.
- Refreshed home, mobile announcements, reduced-motion controls and fewer intermediate local chat updates. No mobile binaries are included.

Run npm ci and npm run check on Node 24 before deploying. Keep existing persistent data and environment settings. Back up your database first.
