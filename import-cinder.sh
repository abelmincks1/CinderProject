#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ -f inventory.tsv && -f research/05-01/model.js ]]; then echo "CINDER already imported"; exit 0; fi
test -z "$(git status --porcelain)" || { echo 'Commit or stash changes first.'; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat Cinder.part0{0..6} > "$tmp/Cinder.bundle"
echo '4ad7f5145520016f6447eeae3e38bc3005bb282e0edbf2ee5a48db8d2decaa94  Cinder.bundle' | (cd "$tmp"; sha256sum -c -)
git bundle verify "$tmp/Cinder.bundle"
git fetch "$tmp/Cinder.bundle" refs/heads/baseline:refs/heads/baseline refs/heads/feature/05-unified-simulation:refs/heads/feature/05-unified-simulation refs/heads/migration:refs/remotes/cinder/import
git merge --no-commit --allow-unrelated-histories refs/remotes/cinder/import
git rm Cinder.part0{0..6}
git commit -m 'Restore CINDER development tree, baseline and R2 history'
echo 'Workspace ready. Run git push origin HEAD baseline feature/05-unified-simulation to publish the expanded tree.'
