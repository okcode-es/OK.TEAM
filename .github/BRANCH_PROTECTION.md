# Branch Protection & Merge Governance (`main`)

Recommended GitHub repository ruleset for `okcode-es/OK.TEAM` (`main` branch), aligned with `.github/workflows/ci.yml` and `.github/CODEOWNERS`.

## Required Ruleset Settings (`main`)
1. **Require a pull request before merging**:
   - Required approving reviews: `1` (enable when collaborating with >= 2 contributors; solo founder mode may allow admin bypass).
   - Dismiss stale pull request approvals when new commits are pushed: `Enabled`.
   - Require review from Code Owners (`.github/CODEOWNERS`): `Enabled`.
2. **Require status checks to pass before merging** (Require branches to be up to date):
   - `Backend Gate & Postgres Migrations`
   - `Frontend Gate & Production Build`
   - `Secret Scan (TruffleHog)`
3. **History & Safety**:
   - Block force pushes: `Enabled`.
   - Restrict deletions: `Enabled`.
   - Require conversation resolution before merging: `Enabled`.

## Apply via GitHub CLI (`gh`)
```bash
gh api --method PUT repos/okcode-es/OK.TEAM/branches/main/protection \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "Backend Gate & Postgres Migrations",
      "Frontend Gate & Production Build",
      "Secret Scan (TruffleHog)"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": true,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
EOF
```
