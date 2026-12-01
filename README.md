# FastRouteCO

## Introduction

FastRouteCO is an intelligent B2B multi-stop assignment and routing 
system for Colombian companies with their own fleet, with dynamic 
optimization for delivery and pickup routes based on the driver's 
starting point, applicable to any economic sector.

Unlike platforms such as Rappi or DidiFood, which connect businesses 
with independent couriers, FastRouteCO is an internal tool that 
companies use to manage and optimize their own employed drivers 
intelligently and automatically.

The platform includes a web panel for administrators and supervisors 
and a mobile app for drivers. The initial rollout is planned for 
Ibagué, Colombia.

## Problem Statement

Colombian companies with their own fleet manage their delivery and 
pickup routes manually. In many cases, orders are assigned via 
WhatsApp, phone calls or in person, while the driver independently 
decides the order of stops. Additionally, the person in charge of 
operations has no real-time information about driver locations and 
no tools to optimize routes.

Companies also lack performance records for each driver and reliable 
evidence that deliveries were completed.

This situation can lead to higher fuel costs, longer delivery times, 
unnecessary travel and limited visibility over the company's operations.

# System Roles

## 1. Platform Administrator

Responsible for managing FastRouteCO as a platform and for managing 
the companies that use the service. This role belongs to the 
FastRouteCO team. In the user stories it appears as "Admin del sistema".

### Main Functions

- Register and manage companies using FastRouteCO.
- Activate or deactivate companies.
- Create and manage administrators for each company.
- Manage subscription plans, pay-per-use rates, credit packages and 
  add-on modules, including their prices and limits.
- View general information about companies.
- Monitor the platform and review the history of system failures and alerts.
- Respond to support requests from companies.
- Manage general system settings.

## 2. Company Administrator

Responsible for managing a company's account within FastRouteCO 
and viewing general information about its operations. In the user 
stories it appears as "Cliente empresa".

### Main Functions

- View and manage company information and settings.
- Manage the company's branches.
- Manage the company's users (logistics supervisors).
- View the contracted plan, subscription status, and the limits 
  and features included in the plan.
- View the credit balance and usage history.
- Choose the service modality (subscription plan or pay-per-use), 
  contract or change it and pay online.
- In pay-per-use, register a payment card, view consumption and charges, 
  and set an optional monthly spending limit.
- Purchase additional credit packages.
- Purchase add-on modules, such as the school transport module (available as an add-on on the Pro plan and in pay-per-use).
- View logistics reports, indicators and general operation statistics.
- Request technical support.
- Manage general system settings.

The Company Administrator can also perform all Logistics Supervisor 
functions, since smaller companies may not have a dedicated supervisor.

## 3. Logistics Supervisor

Responsible for managing and supervising the company's daily 
logistics operations within FastRouteCO.

### Main Functions

- Register and manage drivers.
- Register orders and delivery or pickup points.
- Create and manage routes.
- Assign orders to drivers.
- Execute route optimization.
- Make changes or reassignments to routes when necessary.
- View driver locations and routes on the map in real time.
- Monitor route status and delivery and pickup completion.
- Manage incidents and questions reported by drivers.
- Communicate with drivers about active incidents or questions.
- Generate route reports.
- Manage students and their pickup points (school transport module).

## 4. Driver

The user responsible for completing the deliveries or pickups 
assigned by the logistics supervisor.

### Main Functions

- Log in from the mobile application.
- View the assigned route, its stops and the information for each order.
- Start and end the route.
- Share location via GPS while the route is in progress.
- Allow stop verification via geofencing.
- Mark a delivery or pickup as completed, with photo evidence.
- Report incidents or questions during the route and communicate 
  with the supervisor.
- View the status of the assigned route.
- Keep working without connection and synchronize data when 
  the connection is restored.

# Role Summary

| Role | Main Responsibility |
|---|---|
| **Platform Administrator** | General management of FastRouteCO, companies, plans and support |
| **Company Administrator** | Management of company account, subscription, credits, users and reports. Can also perform supervisor functions |
| **Logistics Supervisor** | Management of drivers, orders, routes and logistics operations |
| **Driver** | Execution of routes and completion of deliveries or pickups |

## Structured prompt (historical)

> This is the original prompt used to generate the first functional 
> requirements. It is kept only as a historical record: its content 
> (actors, plans, constraints, tech stack and optimization approach) 
> has been fully replaced by the current sections of this document, 
> including "System Roles", "Service Modalities", "Payments", 
> "Credit Model", "Tech Stack" and the requirements.


Act as a senior requirements analyst.

Context: B2B web and mobile platform called FastRoute CO for Colombian 
companies with their own driver fleet. The system intelligently assigns 
orders and optimizes multi-stop delivery and pickup routes using AI 
from the driver's real-time starting point. Applicable to any economic 
sector — restaurants, pharmacies, courier services, schools, medical 
delivery, and more. No online payments for now.

Key facts confirmed in real interview with business owner:
- Orders arrive via WhatsApp, phone calls and in-person
- Administrators currently assign orders manually with no visibility 
  of driver location
- Drivers decide their own stop order with no optimization
- No performance records per driver exist
- Drivers are non-technical users (must be simple to use)
- System must work in basic offline mode and sync when reconnected
- Photo evidence required to confirm deliveries
- Business plans to scale to multiple branches in the future

Actors: System Administrator, Client Company, Company Administrator, 
Route Supervisor, Driver, Google Maps API (external)

Modules: role-based login, company and driver management, order and 
pickup point registration, AI multi-stop route optimization (VRP), 
real-time GPS tracking, geofencing stop confirmation, dynamic 
reassignment, logistics reports (basic and advanced), driver-supervisor 
communication, school transport module, subscription plan management

Subscription plans:
- Free Trial: limited time access, up to 3 drivers
- Pro: up to 10 drivers, basic reports, up to 5 branches, chat/email support,
  school module available as an add-on
- Premium: unlimited drivers, advanced reports, multiple branches,
  dedicated support, school module included

Platforms: web panel for administrators and supervisors, 
mobile app for drivers (Android and iOS)

Tech stack: Node.js / Express backend, Google Maps API or 
OpenStreetMap, low-cost cloud hosting

Task: generate 15 functional requirements prioritized with MoSCoW.

Format: markdown table: ID | Priority | Requirement. End with up to 
3 questions whose answers would change the design.

Constraints: each requirement verifies a single capability; no online 
payments, push notifications or chat; mark with [ASSUMED] anything 
the business has not confirmed.

## Service Modalities

Companies can use FastRouteCO under two service modalities: subscription 
plans or pay-per-use. Every new company starts on the Free Trial and then 
chooses one modality. A company has only one active modality at a time.

Prices for both modalities are still to be defined.

### Free Trial

- **Duration:** 7 days, available once per company
- **Drivers:** up to 3
- **Branches:** 1
- **Support:** email or chat
- **School module:** included for testing
- **Credit packages:** not available

### Modality 1: Subscription plans

Fixed monthly or annual price, with everything included in a package.

#### Basic

- **Billing:** monthly or annual
- **Drivers:** up to 3
- **Branches:** 1
- **Support:** email or chat
- **School module:** not available
- **Credit packages:** available

#### Pro

- **Billing:** monthly or annual
- **Drivers:** up to 10
- **Branches:** up to 5
- **Support:** email or chat
- **School module:** available as an add-on
- **Credit packages:** available

#### Premium

- **Billing:** monthly or annual
- **Drivers:** unlimited
- **Branches:** unlimited
- **Support:** dedicated
- **School module:** included
- **Credit packages:** available

### Modality 2: Pay-per-use

A base membership plus charges only for what the company uses.

- **Base membership:** monthly fee that includes platform access, all 
  logistics features and a number of drivers (to be defined)
- **Route optimizations:** charged per successful optimization; failed 
  optimizations are not charged
- **Additional drivers:** monthly fee for each driver above those included
- **Branches:** to be defined
- **Support:** email or chat
- **School module:** available as an add-on
- **Credit packages:** not applicable; each optimization is charged
- **Billing:** consumption is accumulated and charged to the registered 
  card at the end of the month, or earlier when it reaches a defined 
  amount, whichever comes first
- **Spending limit:** optional monthly limit set by the company. It is 
  notified at 80% of the limit; when the limit is reached, new 
  optimizations are blocked until the limit is raised or the next month 
  starts. Routes already optimized can still be completed.

### General rules

- Every new company starts automatically on the Free Trial and can 
  choose a subscription plan or pay-per-use at any time.
- When the Free Trial ends without a chosen modality, the company keeps 
  its data but cannot optimize or start routes.
- When a paid plan is not renewed, or a subscription or pay-per-use 
  charge is rejected, the company keeps its data but cannot optimize or 
  start routes until it pays.
- Paid plans can be billed monthly or annually.
- All modalities include advanced reports.

## Payments

- Payments are made online through Wompi, supporting cards, PSE and Nequi.
- Online payments apply to plan subscriptions (monthly or annual), 
  pay-per-use charges, credit packages and add-on modules.
- In pay-per-use, the card is stored by the payment gateway 
  (tokenization); the platform only keeps a reference to it.
- Purchases are enabled only after the gateway approves the payment.
- On annual plans, credits are still delivered monthly, at a lower 
  total price than 12 monthly payments.
- Cash payments may be added later through the gateway's cash options.

## Credit Model

Applies to the subscription plans and the Free Trial. In pay-per-use, 
each successful optimization is charged instead of consuming credits.

- Each plan includes a number of credits ("solicitudes"): monthly for 
  paid plans, and a fixed amount for the 7-day Free Trial.
- 1 credit = 1 route optimization. Failed optimizations do not consume credits.
- Plan credits are reset every month, also on annual plans.
- Additional credits can be purchased in packages. Unused purchased 
  credits are kept after renewal.
- Each optimization uses plan credits first, then purchased credits.
- The Company Administrator is notified when credits fall below 20%.
- Route optimization is blocked when no credits are available.

## Tech Stack

- **Web panel:** React + Vite + MapLibre
- **Mobile app:** React Native with Expo (development build) + MapLibre
  (Android and iOS)
- **Backend:** Node.js + Express + TypeScript + Prisma
- **Main database:** PostgreSQL (business data, GPS history, live driver
  location as the latest point in `route_locations`, and incident chat
  messages in `incident_messages`)
- **Redis:** Socket.IO adapter and rate limiting only
- **Routing engine:** Neo4j + APOC with the OpenStreetMap road network of
  Ibagué; shortest paths with Dijkstra and stop order with nearest
  neighbor + 2-opt, max 10 stops per route
- **Geocoding:** self-hosted Nominatim
- **Map data:** OpenStreetMap
- **Email service:** Resend
- **Payment gateway:** Wompi (cards, PSE, Nequi)
- **Evidence photo storage:** Cloudinary
- **Offline mode (mobile):** expo-sqlite
- **Hosting:** Azure (Ubuntu VM, Docker Compose, Caddy)

**TypeScript version:** 6.0.x (TypeScript 7.x not yet supported by typescript-eslint; see [typescript-eslint#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940))

**Pending:** production map tile provider [TO BE DEFINED]; whether live location moves to Redis [TO BE DEFINED].

**Initial city:** Ibagué, Colombia.

## Setup and Run

### Prerequisites

- Node.js 22+
- pnpm 12.14.0 (`corepack enable && corepack prepare pnpm@12.14.0 --activate`)
- Docker & Docker Compose
- Android Studio (for mobile development build)

### Initial Setup

```bash
# Install dependencies
pnpm install

# Start local infrastructure (PostgreSQL on 5433, Redis, Neo4j)
docker compose up -d

# Run database migrations
pnpm db:migrate
```

### Geocoding and road network (development)

The backend geocodes addresses with a self-hosted Nominatim instance and
calculates routes with Neo4j. Both need OpenStreetMap data for Tolima:

```bash
# 1. Build the Tolima extract once (requires osmium-tool)
mkdir osm-data
osmium extract -b -76.1,3.1,-74.65,5.1 colombia-latest.osm.pbf -o osm-data/tolima.osm.pbf

# 2. Start Nominatim; the first start imports the extract and takes a while
docker compose --profile geocoding up -d nominatim

# 3. Load the Ibagué road network into Neo4j
pnpm --filter backend osm:import
```

`OSM_BBOX` (south,west,north,east) changes the road network area. When
Nominatim or Neo4j are unavailable the backend keeps working with the last
available data: orders are stored without coordinates and route distances use
an approximate straight line (RNF08). Production uses the same self-hosted
Nominatim with the Tolima extract. The production map tile provider is still
`[TO BE DEFINED]`.

### Development (3 terminals)

```bash
# Terminal 1: Backend API on http://localhost:3000
pnpm dev:backend

# Terminal 2: Web panel on http://localhost:5173
pnpm dev:web

# Terminal 3: Mobile (development build)
pnpm dev:mobile
```

### Mobile: API URLs

- **Android emulator:** `http://10.0.2.2:3000` (configured in `.env.example`)
- **Physical Android device:** Use your PC's local IP (e.g., `http://192.168.1.50:3000`)
- **iOS:** Development build not supported locally; use EAS Build (`pnpm --filter mobile ios`)

### Mobile: Development Build

```bash
# First time only
pnpm --filter mobile exec expo install --fix
pnpm --filter mobile android

# Subsequent runs
pnpm dev:mobile
```

### Tests

```bash
# All tests
pnpm test

# Individual apps
pnpm --filter backend test
pnpm --filter web test
pnpm --filter mobile test
```

### Database

```bash
# Run migrations
pnpm db:migrate

# Open Prisma Studio
pnpm db:studio
```

### Notes

- The PostgreSQL container uses port **5433** on the host (mapped to 5432 internally) to avoid conflicts with local PostgreSQL installations.
- JWT secrets and API keys must be set in each app's `.env` file (copied from `.env.example`).
- Mobile development build requires Android Studio; Expo Go is not supported due to native modules.

### Windows: Docker Desktop memory (WSL 2)

On a 12 GB PC, limit the Docker Desktop WSL 2 VM to 4 GB so Windows, the dev
servers and Android Studio keep enough RAM. Create or edit
`%UserProfile%\.wslconfig`:

```ini
[wsl2]
memory=4GB
swap=4GB
```

```powershell
# PowerShell
notepad $env:USERPROFILE\.wslconfig
wsl --shutdown
```

```bash
# Git Bash
notepad "$USERPROFILE/.wslconfig"
wsl --shutdown
```

Then start Docker Desktop again. `docker-compose.yml` caps each container so
the local stack fits in that VM. The backend, web panel and Expo run on
Windows, outside the VM.

| Service | Expected RAM | Limits |
|---|---:|---|
| WSL kernel + Docker Engine | 300-500 MB | outside container limits |
| PostgreSQL | 100-250 MB | `mem_limit=512m` |
| Redis | 10-50 MB | `mem_limit=256m` |
| Neo4j + APOC | 0.9-1.1 GB | `mem_limit=1280m`; heap 512 MB (initial = max), page cache 256 MB, transaction max 256 MB |
| Nominatim (`geocoding` profile) | 400-800 MB at runtime | `mem_limit=2g`; `shared_buffers=256MB`, `maintenance_work_mem=512MB`, 2 import threads |
| **Total** | **1.4-1.9 GB without Nominatim, 1.8-2.7 GB with it** | **4 GB of container ceilings** |

The Ibagué road network (88,931 intersections, 175,910 segments) needs well
under 100 MB of store, so the 256 MB page cache keeps the whole graph in
memory. The `mem_limit` values are ceilings, not reservations. The initial
Nominatim import is the memory peak; run it with Neo4j stopped
(`docker compose stop neo4j`) and start Neo4j again when it finishes.

A container that exits with code 137 was killed for running out of memory.
Check usage with `docker stats --no-stream`.

### Windows: Android build requirements

On Windows, the Android SDK's bundled `ninja.exe` (version 1.10) does not support long paths, which causes native compilation to fail. To fix this:

1. **Enable long paths in Windows**  
   Run in PowerShell as Administrator:
   ```powershell
   Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name 'LongPathsEnabled' -Value 1
   ```
   Then restart your terminal or computer.

2. **Replace the SDK's `ninja.exe` with the latest Ninja release**  
   - Download the latest `ninja-win.zip` from [ninja-build/ninja releases](https://github.com/ninja-build/ninja/releases)
   - Extract `ninja.exe` and replace the one in your Android SDK at:
     ```
     %ANDROID_SDK_ROOT%\cmake\<version>\bin\ninja.exe
     ```
     (e.g., `C:\Users\<user>\AppData\Local\Android\Sdk\cmake\3.22.1\bin\ninja.exe`)
   - Verify: `ninja --version` should show 1.13.2 or newer.

Without these steps, Gradle's CMake tasks will fail with path-length errors during `pnpm --filter mobile android`.

## Production deployment

The production stack is defined in `docker-compose.prod.yml` and targets a
single Azure for Students x64 (AMD) `Standard_B2als_v2` VM in West US 3: 2
vCPU, 4 GB of RAM, Ubuntu 24.04 LTS x64, a 30 GB disk and a 4 GB swap file.
The x64 size is used because `Standard_B2pls_v2` (ARM64) returned
`NotAvailableForSubscription` in West US 3 for this subscription; the
subscription only allows `eastus2`, `northcentralus`, `brazilsouth`, `westus3`
and `canadacentral`. It runs on 49 USD of Azure for Students credit (no credit
card) that expires on 2027-02-27. The VM costs 27.45 USD per month at 730
hours; with the static IP and the OS disk the total is about 33.50 USD per
month, so running it 24/7 exhausts the credit in about 44 days. The VM is
stopped and deallocated when it is not in use to save credit. Docker Compose
runs PostgreSQL, Redis, Neo4j with APOC, Nominatim (Tolima extract) and the
backend. Caddy serves the web panel from the same VM and provides automatic
HTTPS for `<public-ip>.sslip.io`, without buying a domain.

Only ports 80 and 443 are published. PostgreSQL, Redis, Neo4j, Nominatim and
the backend stay on the internal Docker network. See
`docs/deployment-plan.md` for the monthly cost estimate and the credit
duration.

### Memory budget (4 GB)

The stack is tuned for 4 GB of RAM plus a 4 GB swap file. Expected consumption:

| Component | Expected RAM | Limits |
|---|---:|---|
| Ubuntu + Docker | 400-600 MB | system processes |
| PostgreSQL | 250-400 MB | `mem_limit=768m`; `shared_buffers=128MB`, `work_mem=16MB`, `maintenance_work_mem=128MB`, 50 connections |
| Redis | 50-130 MB | `mem_limit=192m`; `maxmemory=128mb`, `noeviction`, append-only file |
| Neo4j + APOC | 900-1200 MB | `mem_limit=1536m`; heap 256-512 MB, page cache 512 MB, transaction max 256 MB, JVM overhead |
| Nominatim (PostgreSQL + Apache) | 700-1000 MB at runtime | `mem_limit=3g`, `memswap_limit=4g`; `shared_buffers=256MB`, `maintenance_work_mem=512MB`, `work_mem=16MB`, 1 import thread |
| Backend (Node) | 200-350 MB | `mem_limit=512m`; `NODE_OPTIONS=--max-old-space-size=384` |
| Caddy | 50-100 MB | `mem_limit=256m`; TLS termination and static files |
| **Total** | **2.5-3.5 GB typical** | **6.3 GB of hard container ceilings** |

The `mem_limit` values in `docker-compose.prod.yml` are ceilings, not
reservations; the typical total stays at 2.5-3.5 GB. Only Nominatim may use
1 GB of swap during the initial import. The other containers are capped at
their RAM limit with `memswap_limit` equal to `mem_limit`.

The Nominatim import is the memory peak: it can reach 2-3 GB and uses swap,
which makes the first import slower. Do not run it while other heavy jobs are
active. After the import, the steady state fits in 4 GB; monitor with
`free -h` and `docker stats`. If the swap is constantly in use, move Nominatim
to a separate instance or switch its `IMPORT_STYLE` to `address`.

### Container images

The deployed VM is x64. Every image publishes `linux/amd64` and `linux/arm64`,
so the x64 VM needs no `docker-compose.prod.yml` change. Verified with
`docker buildx imagetools inspect` on 2026-11-15:

| Image | ARM64 | AMD64 |
|---|---|---|
| `node:22-alpine` | yes | yes |
| `postgres:16-alpine` | yes | yes |
| `redis:7-alpine` | yes | yes |
| `neo4j:5-community` | yes | yes |
| `mediagis/nominatim:5.3` | yes | yes |
| `caddy:2-alpine` | yes | yes |

`mediagis/nominatim:5.3` ARM64 manifest:
`sha256:35a584f18eab044f7241082c877900de771e50adeb22e73196ff5ec151fae386`.

Build the images on the VM itself for the VM's architecture. Prisma downloads
its native engine at build time, so building natively on x64 keeps the runtime
image consistent with the VM.

### Azure setup

#### Resource group and VM

1. In **Cost Management + Billing**, confirm the Azure for Students
   subscription is active, the remaining credit (49 USD) and the expiry
   (2027-02-27). No credit card is needed.
2. Create the resource group `fastrouteco-rg` in West US 3.
3. Create the VM:
   - Size **Standard_B2als_v2** (x64/AMD, 2 vCPU, 4 GB RAM). See "Size and
     region note" if it is unavailable.
   - Image **Ubuntu Server 24.04 LTS x64** (generation 2).
   - Authentication with an SSH public key.
   - OS disk **30 GiB Standard SSD** (billed as E4 32 GiB). The Premium SSD
     P6 64 GiB is an option only if the student disk allowance covers it.
   - New **Standard SKU, static IPv4** public IP.
   - New network security group with the rules below.
4. Connect with `ssh -i <key> azureuser@<public-ip>` and update the system:

   ```bash
   sudo apt update && sudo apt upgrade -y
   ```

#### Size and region note

The deployment uses `Standard_B2als_v2` because `Standard_B2pls_v2` (ARM64)
returned `NotAvailableForSubscription` in West US 3 for the Azure for Students
subscription. This subscription only allows deployments in `eastus2`,
`northcentralus`, `brazilsouth`, `westus3` and `canadacentral`.

Check the chosen size before creating the VM:

```bash
az vm list-skus --location westus3 --size Standard_B2als_v2 --all --output table
az vm list-usage --location westus3 --output table
```

- The deployed region is West US 3. East US 2 and North Central US cost the
  same if West US 3 becomes unavailable.
- Canada Central and Brazil South cost more and are not preferred.
- If `Standard_B2als_v2` is unavailable, use another x64 4 GB B-series size
  such as `Standard_B2s` (older generation, widely available).
- Do not use `Standard_B2pts_v2` or `Standard_B2ats_v2`: they have 1 GiB of
  RAM, even though they are in the free 750-hour allowance.
- Every image also publishes `amd64`, so the x64 VM needs no
  `docker-compose.prod.yml` change. Rebuild on the VM and update `DOMAIN` if
  the public IP changes.

#### Static public IP

Confirm the address is **Standard SKU** with **Assignment: Static** and that it
is associated with the VM NIC. It survives deallocation, so
`<public-ip>.sslip.io` stays stable while the VM exists. If the IP is released,
the hostname changes and Caddy must issue a new certificate.

#### Network security group

Inbound rules only:

| Priority | Name | Port | Protocol | Source | Action |
|---:|---|---|---|---|---|
| 100 | SSH | 22 | TCP | your public IP `/32` | Allow |
| 110 | HTTP | 80 | TCP | Internet | Allow |
| 120 | HTTPS | 443 | TCP | Internet | Allow |
| 4096 | DenyAllInbound | Any | Any | Any | Deny |

Remove any default SSH rule open to the world. Do not open PostgreSQL (5432),
Redis (6379), Neo4j (7474/7687), Nominatim (8080) or the backend (3000): they
only listen on the internal Docker network. Leave the default outbound rule
(all traffic) so the VM can pull images and reach Resend, Wompi, Cloudinary and
the Overpass API.

#### Budget alert

1. Open **Cost Management + Billing → Budgets → Add**.
2. Scope the subscription or the resource group, monthly amount **40 USD**.
3. Add alerts at **50%, 80% and 100% of actual cost** and **100% of forecasted
   cost**, with your email.
4. A budget sends notifications; it does not stop resources. Deallocate the VM
   manually or use auto-shutdown, and keep a reminder for **2027-02-27**, when
   the credit expires.

#### Stop and deallocate

Use **Stop (deallocate)** in the portal or:

```bash
az vm deallocate --resource-group fastrouteco-rg --name fastrouteco-vm
az vm start --resource-group fastrouteco-rg --name fastrouteco-vm
```

A plain stop that keeps the VM allocated still bills compute. Deallocation
releases compute; the OS disk and the static public IP keep billing at about
**6.05 USD per month**. For demo-only use, enable **Auto-shutdown** (VM →
Operations → Auto-shutdown) at a fixed time in `America/Bogota`.

#### Swap file

Create a 4 GB swap file and make it persistent:

```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swap.conf
sudo sysctl --system
```

Verify with `free -h` and `swapon --show`. The swap absorbs the Nominatim
import peak; keep swappiness low so normal operation stays in RAM.

### First deployment

1. Provision the Azure resources (resource group, VM, static public IP, network
   security group, budget alert and swap) as described in "Azure setup" above.
   Do not create a DNS record and do not buy a domain.
2. Install Docker Engine and the Docker Compose plugin on the VM.
3. Clone the repository and create the environment files:

   ```bash
   cp production.env.example production.env
   cp backend/production.env.example backend/production.env
   ```

   Fill in `production.env` (`DOMAIN=<public-ip>.sslip.io`, database and
   service passwords, Wompi public key, map style URL) and
   `backend/production.env` (JWT secrets, Resend, Wompi and Cloudinary
   credentials, and `EMAIL_FROM`). These files are ignored by Git. Without the
   Wompi, Resend and Cloudinary values the API starts but email, card setup and
   evidence upload fail.
4. Place `osm-data/tolima.osm.pbf` on the VM. You can build it once with
   `osmium extract` as described above and upload it.
5. Build and start the stack:

   ```bash
   docker compose --env-file production.env -f docker-compose.prod.yml up -d --build
   ```

6. The backend applies pending Prisma migrations on start. The first Nominatim
   start imports the Tolima extract and can take a long time; follow it with
   `docker compose --env-file production.env -f docker-compose.prod.yml logs -f nominatim`.
7. Load the Ibagué road network into Neo4j and seed the initial data:

   ```bash
   docker compose --env-file production.env -f docker-compose.prod.yml exec backend node dist/scripts/osm-import.js
   docker compose --env-file production.env -f docker-compose.prod.yml exec backend node dist/scripts/seed.js
   docker compose --env-file production.env -f docker-compose.prod.yml exec backend node dist/scripts/seed-admin.js
   ```

   The seeds run from the compiled `dist/` output, so the production container
   does not need `pnpm`, `tsx` or development dependencies. Prefer the
   interactive prompt for `seed-admin`: it asks for the email and the password
   and never writes them to disk. Passing them as environment variables is also
   supported, but they stay in the shell history:

   ```bash
   docker compose --env-file production.env -f docker-compose.prod.yml exec \
     -e SEED_ADMIN_EMAIL=admin@example.com \
     -e SEED_ADMIN_PASSWORD='<password>' \
     backend node dist/scripts/seed-admin.js
   ```

8. Caddy requests the HTTPS certificate automatically for
   `<public-ip>.sslip.io`; ports 80 and 443 must be open. Open
   `https://<public-ip>.sslip.io` to verify the panel and
   `https://<public-ip>.sslip.io/health` for the API. The endpoint returns `503`
   when PostgreSQL or Redis is down and `200` with `"status":"degraded"` when
   only Neo4j is unavailable.

### Email delivery (Resend)

Transactional emails (company registration, invitations and support responses)
are sent with Resend from `EMAIL_FROM`. It defaults to
`FastRouteCO <onboarding@resend.dev>`, the sender Resend allows without a
verified domain. Delivery failures are logged with the error code and message
returned by Resend.

Known limitation: without a verified domain in Resend, `onboarding@resend.dev`
only delivers to the email address of the Resend account itself. Any other
recipient is rejected with a 403 error and the email is not sent. To deliver to
company users, verify a domain in Resend, set `EMAIL_FROM` to an address on that
domain and redeploy the backend.

### Backups

`scripts/backup-postgres.sh` writes a compressed daily `pg_dump` to `backups/`
and keeps the last 7 files. Run it from cron on the VM:

```bash
chmod +x scripts/backup-postgres.sh
# 03:00 every day
0 3 * * * /home/azureuser/FastRouteCO/scripts/backup-postgres.sh
```

Copy the dumps outside Azure regularly; the credit expires on 2027-02-27.

Restore a dump with:

```bash
gunzip -c backups/fastrouteco_<timestamp>.sql.gz | \
  docker compose --env-file production.env -f docker-compose.prod.yml exec -T postgres \
  psql -U postgres -d fastrouteco
```

### Billing jobs

The backend starts an in-process scheduler that runs the billing job every day
at `00:10` in `America/Bogota`. The job closes pay-per-use periods, expires
trials and subscriptions, resets annual-plan credits, and sends the expiry and
renewal notices. It is idempotent and uses a PostgreSQL advisory lock, so
running it from several backend replicas or from cron at the same time does not
duplicate work.

To run it manually or from an external cron/systemd timer:

```bash
# development
pnpm --dir backend billing:jobs

# production container
docker compose --env-file production.env -f docker-compose.prod.yml exec backend \
  node dist/scripts/billing-jobs.js
```

Set `BILLING_JOBS_DISABLED=true` in the backend environment to disable the
in-process scheduler when an external timer is preferred.

### Updates

```bash
git pull
docker compose --env-file production.env -f docker-compose.prod.yml up -d --build
```

`backend` and `web` rebuild; migrations run automatically when the backend
container starts.

### Mobile release builds

Android and iOS release builds use EAS Build (`RNF05`). Set the variables from
`mobile/production.env.example` in the EAS environment and run the existing
Expo commands. EAS credentials and store accounts are managed outside this
repository.

## AI tooling (MCP)

`opencode.json` configures two read-only MCP servers: GitHub (read-only via
`X-MCP-Readonly`) and Postgres (`crystaldba/postgres-mcp` in restricted access
mode). The Postgres server targets only the local development database. Both
read their credentials from environment variables, which are never stored in the
repository: `GITHUB_PERSONAL_ACCESS_TOKEN` for GitHub and `FASTROUTE_DB_URI` for
Postgres.

## AI tooling (Claude Code)

Claude Code follows the same rules as OpenCode through versioned files:

- `CLAUDE.md`: project instructions (language, commits, traceability, secrets, protected folders).
- `.claude/settings.json`: permissions mirroring `opencode.json`. Secret files and
  `evaluations/` are blocked, force push and `git reset --hard` are denied, and `git push`
  and `rm` ask first.
- `.mcp.json`: the same MCP servers enabled in OpenCode (GitHub read-only, Postgres in
  restricted mode, Context7). Credentials come from `GITHUB_PERSONAL_ACCESS_TOKEN` and
  `FASTROUTE_DB_URI`; Claude Code asks to approve project servers on first use.
- Personal overrides go in `.claude/settings.local.json`, which is git-ignored.

## Glossary

- **Route (ruta):** the set of orders assigned to one driver for a given 
  day. Each order becomes a stop; optimization defines the order of the stops.
- **Incident (incidencia):** a problem or question reported by a driver 
  during a route. It is not used for platform failures.
- **Failure or alert (fallo o alerta):** a technical problem of the 
  platform, monitored by the Platform Administrator.
- **Credit (solicitud):** the unit consumed by each route optimization 
  in the subscription plans and the Free Trial.
- **Service modality (modalidad de servicio):** the way a company pays for 
  FastRouteCO: a subscription plan or pay-per-use.
- **Pay-per-use (pago por uso):** modality with a base membership plus 
  charges for each successful optimization and each additional driver.
- **Spending limit (tope de gasto):** optional monthly maximum that a 
  pay-per-use company can set to control its charges.
- **Company status (estado de la empresa):** active or inactive. Decided 
  only by the Platform Administrator. An inactive company's users cannot 
  log in. It is independent of the subscription status.
- **Subscription status (estado de la suscripción):** applies to both 
  modalities. Active (current and paid), expired (Free Trial ended without 
  a chosen modality, paid plan not renewed, or a subscription or 
  pay-per-use charge rejected; the company cannot optimize or start routes 
  until it pays) or inactive (replaced by another plan or modality; kept 
  only as history).
- **Company Administrator (cliente empresa):** the user who manages a 
  company's account. Called "Cliente empresa" in the user stories.
- **Platform Administrator (admin del sistema):** a member of the 
  FastRouteCO team. Called "Admin del sistema" in the user stories.
- **Add-on module (módulo adicional):** a sector-specific feature, such as 
  school transport, that can be included in a plan or purchased separately.

## Functional Requirements

| ID | Requirement |
|---|---|
| RF01 | Create routes by grouping the orders assigned to a driver for a given day |
| RF02 | Register and manage client companies in the system |
| RF03 | Register and manage the drivers of each company's fleet |
| RF04 | Register delivery or pickup orders with their type, address, customer data, description, arrival channel and priority (normal or urgent) |
| RF05 | Suggest the most suitable driver for each order based on availability and location, and let the supervisor confirm or change the assignment |
| RF06 | Dynamically optimize the multi-stop route for each driver from their starting point |
| RF07 | Reassign orders or routes in real time when incidents or cancellations occur |
| RF08 | Display the real-time status and location of each driver on the map |
| RF09 | Notify the driver of their assigned route with the stop order through the mobile app |
| RF10 | Confirm completed delivery or pickup by the driver |
| RF11 | Generate operational efficiency reports by route, driver and company |
| RF12 | Manage the school transport module with student pickup points |
| RF13 | Obtain and update the driver's geographic location in real time via GPS integrated in the mobile app, and store the complete GPS trail of each route, including periods without connection |
| RF14 | Automatically detect and record the driver's arrival at each delivery or pickup point using GPS (geofencing), allowing manual marking when arrival is not detected |
| RF15 | Calculate distances and routes with the platform's own routing engine over the OpenStreetMap road network, and use OpenStreetMap to obtain coordinates from addresses and display maps |
| RF16 | Require drivers to upload at least one photo as evidence when confirming a completed delivery or pickup |
| RF17 | Enable basic offline mode on the driver's mobile app, synchronizing data automatically when internet connection is restored |
| RF18 | Manage subscription plans and pay-per-use rates, with their limits (drivers, branches, support, credits, and prices) |
| RF19 | Start every new company on a 7-day Free Trial, and restrict route optimization and route start when the Free Trial ends without a chosen modality, a paid subscription expires or a pay-per-use charge is rejected |
| RF20 | Manage each company's credit balance: consume one credit per successful optimization, reset plan credits monthly and keep a history of all movements |
| RF21 | Allow companies to purchase additional credit packages |
| RF22 | Allow Pro plan and pay-per-use companies to purchase add-on modules (school transport module) |
| RF23 | Manage company users (logistics supervisors) and branches, enforcing the branch limit of the active plan |
| RF24 | Allow drivers to start and end their assigned route from the mobile app |
| RF25 | Allow drivers to report incidents or questions during the route and communicate with the supervisor about them |
| RF26 | Register and respond to technical support requests from companies, and record a history of platform failures and alerts |
| RF27 | Notify users of relevant events: company registration confirmation, access details for new Company Administrators, support responses, driver messages, low credit balance, Free Trial ending (two days before), upcoming renewals, payment results, completed purchases, pay-per-use charges and spending limit alerts |
| RF28 | Allow companies to contract or change their plan and pay online through a payment gateway, with monthly or annual billing |
| RF29 | Allow companies to choose the pay-per-use modality and register a payment card through the payment gateway |
| RF30 | Accumulate pay-per-use charges for each successful optimization and each additional driver, and bill them at the end of the month or when a defined amount is reached |
| RF31 | Show pay-per-use consumption and charge history, indicate whether a subscription plan would have been more convenient for the period's consumption, and allow companies to set an optional monthly spending limit |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| RNF01 | The system must calculate and generate the optimized route in a maximum of 10 seconds |
| RNF02 | The system must update each driver's GPS location in real time with a maximum interval of 5 seconds |
| RNF03 | The system must be available 99% of the time during client companies' operational hours |
| RNF04 | The system must authenticate all users ensuring each actor only accesses the functions corresponding to their role. The Company Administrator can also access all Logistics Supervisor functions |
| RNF05 | The driver's mobile app must be compatible with Android and iOS devices |
| RNF06 | The system must be scalable to support growth in the number of companies, drivers and orders without degrading performance |
| RNF07 | The driver's mobile app must keep its basic functions (viewing the assigned route, registering arrivals, confirming deliveries with photos, reporting incidents, ending the route and recording the GPS trail) without internet connection, synchronizing data when the connection is restored |
| RNF08 | The system must keep operating with the last available data when the external map service is unavailable |
| RNF09 | Each company must only be able to access its own data |
| RNF10 | The driver's mobile app must be simple enough to be used by non-technical users |
| RNF11 | The system must not store card data; payments are processed entirely by the payment gateway |