#!/bin/bash
# 보관 전 워크트리 상태를 한 줄씩 출력한다. 읽기만 하고 아무것도 바꾸지 않는다.
# 사용: bash inspect.sh <워크트리 경로>...
# MR 조회를 스크립트로 두는 이유: glab api 의 merge_requests 경로가 명령줄에 그대로 있으면
# MR 생성 전 리뷰 훅이 조회도 생성으로 오인해 막는다.
for d in "$@"; do
  if [ ! -d "$d" ]; then echo "== $d"; echo "missing=1"; continue; fi
  echo "== $d"
  if ! git -C "$d" rev-parse --git-dir >/dev/null 2>&1; then echo "git=0"; continue; fi
  b=$(git -C "$d" branch --show-current)
  base=$(git -C "$d" symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##')
  [ -z "$base" ] && base=$(git -C "$d" ls-remote --symref origin HEAD 2>/dev/null | sed -n 's#^ref: refs/heads/\([^[:space:]]*\).*#\1#p')
  git -C "$d" fetch -q origin "$base" 2>/dev/null
  remote=$(git -C "$d" remote get-url origin 2>/dev/null)
  echo "branch=${b:-DETACHED} base=$base remote=$remote"
  echo "tracked_changes=$(git -C "$d" status --porcelain --untracked-files=no | wc -l | tr -d ' ')"
  echo "untracked=$(git -C "$d" ls-files --others --exclude-standard | wc -l | tr -d ' ')"
  common=$(cd "$d" && cd "$(git rev-parse --git-common-dir)/.." && pwd)
  # 보관하면 무시 파일도 워크트리와 함께 지워진다. 빌드 캐시와 메인 checkout 에도 있는 파일을 빼면 이 워크트리에만 있는 작업물이 남는다
  only_here=""
  while IFS= read -r f; do
    [ -e "$common/$f" ] || only_here="$only_here $f"
  done < <(git -C "$d" ls-files --others --ignored --exclude-standard --directory | grep -v -E '(^|/)(node_modules|\.next|\.turbo|\.husky|\.astro|dist|build|coverage|\.pnpm-store|storybook-static|\.playwright-mcp|\.superpowers)/')
  echo "ignored_only_here=$(echo $only_here | cut -c1-300)"
  if [ -n "$b" ]; then
    if up=$(git -C "$d" rev-parse --quiet --verify --symbolic-full-name "$b@{upstream}" 2>/dev/null) && git -C "$d" rev-parse --quiet --verify "$up" >/dev/null; then
      echo "unpushed=$(git -C "$d" rev-list --count "$up..$b")"
    else
      echo "unpushed=no-upstream"   # 원격 브랜치가 없거나(머지 후 삭제 포함) 처음부터 push 안 함
    fi
  fi
  echo "ahead_of_base=$(git -C "$d" rev-list --count "origin/$base..HEAD" 2>/dev/null)"
  if git -C "$d" merge-base --is-ancestor HEAD "origin/$base" 2>/dev/null; then echo "head_in_base=1"; else echo "head_in_base=0"; fi
  echo "main_checkout=$common"
  if [ -f "$common/paseo.json" ] && grep -q '"teardown"' "$common/paseo.json"; then echo "teardown=1"; else echo "teardown=0"; fi
  echo "tmp_branches=$(git -C "$d" for-each-ref --format='%(refname:short)' 'refs/heads/tmp/*' | tr '\n' ' ')"
  # 저장소 전체 기준이라 다른 세션 것도 섞인다. 지우기 전에 각각 확인한다
  echo "tool_worktrees=$(git -C "$d" worktree list --porcelain | sed -n 's#^worktree ##p' | grep '/\.claude/worktrees/' | tr '\n' ' ')"
  host=$(echo "$remote" | sed -E 's#^[a-z+]+://##; s#^[^@/]*@##; s#[:/].*$##')
  case "$host" in
    *gitlab*)
      path=$(echo "$remote" | sed -E "s#^.*$host(:[0-9]+/|[:/])##; s#\.git\$##")
      enc=$(jq -rn --arg p "$path" '$p|@uri')
      if [ -n "$b" ]; then
        glab api --hostname "$host" "projects/$enc/merge_requests?source_branch=$b&state=all" 2>/dev/null \
          | jq -r '"mrs=" + ([.[] | "!\(.iid):\(.state):\(.target_branch):\(.title)"] | join(" | "))'
      fi
      ;;
  esac
done
