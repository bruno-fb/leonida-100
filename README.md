# 🏝️ Leonida 100%

### Explore Leonida. Discover everything. Reach 100%.

**Leonida 100%** is an independent, self-hosted completion tracker for *Grand Theft Auto VI*. It pairs an interactive map with a detailed checklist, so you can keep track of required objectives and all the optional discoveries along the way.

> A personal exploration log for the biggest 100% run in Leonida.

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![SQLite](https://img.shields.io/badge/SQLite-persistent%20progress-003B57?logo=sqlite&logoColor=white)](https://sqlite.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![Leaflet](https://img.shields.io/badge/Maps-Leaflet-199900?logo=leaflet&logoColor=white)](https://leafletjs.com/)

---

## ✨ What it does

- **Explore an interactive map** — browse community-mapped locations and named places.
- **Track the official checklist separately** — distinguish entries flagged by the source dataset as 100% completion requirements from optional discoveries.
- **Go beyond 100%** — track everything in the dataset, not just the required objectives.
- **Filter your hunt** — narrow entries by region, category, completion state, and source.
- **Keep personal notes** — add context to individual locations.
- **See your progress** — monitor required completion and all-tracked completion independently.
- **Back up your run** — export and import progress as JSON.
- **Keep data local** — progress is stored in SQLite; no account or hosted service is required.

## 🗺️ Screenshots

_Add screenshots or a short demo GIF here once the interface is ready to show._

<!-- Suggested:
![Leonida 100% map view](docs/images/map-view.png)
![Progress and checklist](docs/images/progress-view.png)
-->

## 🚀 Run locally with Docker

### Requirements

- Docker Desktop or Docker Engine
- Docker Compose

### Start

```bash
git clone https://github.com/bruno-fb/leonida-100.git
cd leonida-100
docker compose up --build -d
```

Open **http://localhost:3001**.

On first startup, the app attempts to sync the community map dataset automatically. You can also trigger a refresh from the app's sidebar.

### Useful commands

```bash
# Follow application logs
docker compose logs -f

# Refresh map data manually
docker compose exec leonida npm run sync:data

# Stop the app
docker compose down

# Rebuild after source changes
docker compose up --build -d
```

## 💾 Your progress, your machine

Progress and notes are stored in a local SQLite database:

```text
./data/progress.sqlite
```

Docker mounts `./data` into the container, so your progress survives restarts and rebuilds. Use the in-app JSON export as an additional backup, and keep a copy of the `data/` directory.

No login. No remote progress account. Your checklist stays with your deployment.

## 📊 Two ways to measure completion

| View | What it counts |
| --- | --- |
| **100% required** | Entries belonging to categories marked `completion: true` in the upstream dataset |
| **Everything tracked** | All tracked map locations and named places, including optional discoveries |

This keeps the game's completion-oriented checklist distinct from the larger personal goal of discovering everything.

## 🧱 Built with

| Layer | Technology |
| --- | --- |
| UI | React |
| Build tooling | Vite |
| Map | Leaflet |
| API | Node.js + Express |
| Local database | SQLite via better-sqlite3 |
| Deployment | Docker Compose |

## 🧭 Map data & attribution

Map data is sourced from **[Open GTA 6 Map](https://github.com/fbritoferreira/gta6)**. The project consumes its published JSON data and map tiles. The upstream project is licensed under **CC BY 4.0**; please retain the applicable attribution when reusing its data or assets.

This repository is an independent fan-made project. It is **not affiliated with, endorsed by, or sponsored by Rockstar Games or Take-Two Interactive**. *Grand Theft Auto* and related marks belong to their respective owners.

## 🛠️ Project status

This is an evolving personal project. Dataset coverage and region labels depend on the upstream community map and may change as that project develops. District boundaries and classifications should be treated as community-provided approximations, not official in-game definitions.

Planned improvements:

- [ ] Add polished screenshots and a short walkthrough
- [ ] Validate region/category coverage against upstream data
- [ ] Expand checklist organization as the map dataset grows
- [ ] Add automated build and container checks

## 🤝 Contributions

Issues, bug reports, and thoughtful improvements are welcome. If you submit a change, please include clear reproduction steps for bugs and screenshots for visual changes where possible.

## 📜 License

The application code in this repository is intended to be released under the **MIT License**. The upstream map data and third-party assets retain their own licenses and attribution requirements. Add a `LICENSE` file before treating the repository's code license as formally published.

---

<p align="center">
  <strong>LEONIDA 100%</strong><br/>
  <sub>Every street. Every secret. Every last percent.</sub>
</p>
