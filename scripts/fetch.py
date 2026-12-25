"""Refresh data.json from the GitHub GraphQL API. Runs inside GitHub Actions.

Needs GITHUB_TOKEN; Pillow is used for the pixel avatar.
"""
import io
import json
import os
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
cfg = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
TOKEN = os.environ["GITHUB_TOKEN"]
IGNORED_LANGUAGES = {"Jupyter Notebook"}  # notebook output would dwarf real code


def graphql(query, **variables):
    req = urllib.request.Request(
        "https://api.github.com/graphql",
        data=json.dumps({"query": query, "variables": variables}).encode(),
        headers={"Authorization": f"Bearer {TOKEN}", "User-Agent": "profile-cards"},
    )
    with urllib.request.urlopen(req, timeout=30) as res:
        body = json.load(res)
    if body.get("errors"):
        raise SystemExit(body["errors"])
    return body["data"]


USER = """
query($login: String!) {
  user(login: $login) {
    id
    avatarUrl(size: 400)
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false,
                 orderBy: {field: PUSHED_AT, direction: DESC}) {
      totalCount
      nodes {
        name
        stargazerCount
        defaultBranchRef { name }
        languages(first: 10) { edges { size node { name } } }
      }
    }
  }
}
"""

HISTORY = """
query($owner: String!, $name: String!, $author: ID!) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { target { ... on Commit {
      history(first: 6, author: {id: $author}) {
        nodes { abbreviatedOid messageHeadline committedDate }
      }
    } } }
  }
}
"""


def pixel_avatar(url):
    from PIL import Image, ImageOps

    with urllib.request.urlopen(url, timeout=30) as res:
        image = Image.open(io.BytesIO(res.read())).convert("L")
    image = ImageOps.autocontrast(image.resize((40, 40), Image.LANCZOS))
    flat = list(image.getdata())
    return ["".join(str(min(4, v * 5 // 256)) for v in flat[r * 40:(r + 1) * 40]) for r in range(40)]


def main():
    login = cfg["username"]
    user = graphql(USER, login=login)["user"]
    year = user["contributionsCollection"]
    repos = user["repositories"]

    languages = {}
    commits = []
    for repo in repos["nodes"]:
        for edge in repo["languages"]["edges"]:
            name = edge["node"]["name"]
            if name not in IGNORED_LANGUAGES:
                languages[name] = languages.get(name, 0) + edge["size"]
    # the profile repo itself is skipped so bot updates do not fill the log
    recent = [r for r in repos["nodes"] if r["defaultBranchRef"] and r["name"] != login][:6]
    for repo in recent:
        ref = graphql(HISTORY, owner=login, name=repo["name"], author=user["id"])["repository"]["defaultBranchRef"]
        for c in ref["target"]["history"]["nodes"]:
            commits.append({"sha": c["abbreviatedOid"][:7], "repo": repo["name"],
                            "branch": repo["defaultBranchRef"]["name"],
                            "message": c["messageHeadline"], "date": c["committedDate"]})
    commits.sort(key=lambda c: c["date"], reverse=True)

    data = {
        "avatar": pixel_avatar(user["avatarUrl"]),
        "stats": {
            "commits": year["totalCommitContributions"],
            "prs": year["totalPullRequestContributions"],
            "issues": year["totalIssueContributions"],
            "stars": sum(r["stargazerCount"] for r in repos["nodes"]),
            "repos": repos["totalCount"],
        },
        "languages": dict(sorted(languages.items(), key=lambda kv: -kv[1])),
        "days": [[d["date"], d["contributionCount"]]
                 for w in year["contributionCalendar"]["weeks"] for d in w["contributionDays"]],
        "commits": commits[:6],
    }
    (HERE / "data.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
