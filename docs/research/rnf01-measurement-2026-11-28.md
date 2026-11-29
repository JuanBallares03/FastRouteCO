# RNF01 — Route optimization with route geometry (2026-11-28)

Measurement of route optimization against RNF01 (a route is optimized in 10 seconds or less) after adding the route geometry (issue #29, RF06, RF15). Optimizing now also computes the Dijkstra street path of each leg, from the driver's start point to the last stop without a return leg, and stores it in `route_optimizations.route_geometry`. The previous baseline is `rnf01-measurement-2026-11-17.md`; this document does not replace it.

## Configuration

| Item | Value |
|---|---|
| Host | Local development machine: AMD Ryzen 5 5500U (12 logical processors), Windows 11, Docker Desktop on a 4 GB WSL 2 VM |
| Containers | `docker-compose.yml` limits: Neo4j 1280 MB (256 MB page cache), PostgreSQL 512 MB, Redis 256 MB |
| Road network | Ibagué, 88,931 intersections and 175,910 segments; 12,761 intersections inside the sample box |
| Sample center | 4.4389, -75.2322 (Ibagué) |
| Sample radius | 3,000 m |
| Stops per case | 10, 25, 50 |
| Runs per case | 5 (the first run is discarded as warm-up) |
| Random seed | Fixed `mulberry32` seed per case: 1010, 1025 and 1050 (same as the baseline) |
| Measurement script | `backend/src/scripts/measure-optimization.ts` |
| Geometry source | `Neo4jRoutingEngine.routeGeometry` in `backend/src/lib/routing.ts` |
| Peak RSS | 95 MB |

The host differs from the baseline (production Azure `Standard_B2als_v2`), so the matrix times are comparable in order of magnitude only. The geometry time is the new figure this document adds.

## Method

Same as the baseline, plus one step per run: after the order algorithm, the script calls `routeGeometry()` with the start point and the stops in optimized order. It times that call with `performance.now()` and records the point count, the JSON size and the gzipped size of the stored geometry. Total time is matrix + order algorithm + geometry.

`routeGeometry()` runs one nearest-node query for all points and one Cypher query that unwinds the `N - 1` consecutive pairs and calls `apoc.algo.dijkstra` once per pair: 10 searches for 10 stops, compared with 110 for the matrix.

## Results

| Stops | Valid samples | Matrix median (ms) | Matrix max (ms) | Geometry median (ms) | Geometry max (ms) | Total median (ms) | Total max (ms) | Meets RNF01 (10,000 ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|:---:|
| 10 | 4/4 | 5,018.8 | 5,334.6 | 515.5 | 620.6 | 5,578.8 | 5,814.6 | Yes |
| 25 | 4/4 | 20,976.0 | 22,162.4 | 860.9 | 1,180.4 | 21,838.3 | 23,343.7 | No |
| 50 | 4/4 | 75,157.9 | 89,275.8 | 1,473.6 | 2,205.7 | 76,584.3 | 91,487.2 | No |

No sample had approximate legs. The order algorithm stayed below 7 ms in every case.

### Geometry size (last valid sample)

| Stops | Distance (km) | Points | JSON (KB) | Gzip (KB) |
|---:|---:|---:|---:|---:|
| 10 | 38.78 | 1,427 | 31.1 | 8.3 |
| 25 | 48.09 | 1,671 | 37.5 | 9.1 |
| 50 | 66.13 | 2,665 | 60.7 | 14.3 |

Coordinates are rounded to 6 decimals (about 0.1 m). Production compresses API responses (`encode zstd gzip` in `deploy/Caddyfile`), so a 10-stop route adds about 8 KB to the route response. The sample stops are spread at random over a 3 km radius, so real routes with closer stops are expected to be shorter and lighter.

### Cold start

The discarded warm-up run of the 10-stop case, with Neo4j just started, took 10,597.7 ms for the matrix and 840.7 ms for the geometry: about 11.4 s in total, over the RNF01 limit. The matrix alone was already over the limit, so this risk existed before the geometry and is not solved by computing the geometry in the background. It is recorded as pending in `docs/build-log.md`.

## Conclusion

The geometry adds about 0.5 s (about 10 %) to a 10-stop optimization. The total stays at 5.6 s median and 5.8 s maximum, below the 10 s of RNF01, so the geometry is computed synchronously inside the optimization request and no background computation is needed. The 10-stop limit (`MAX_ROUTE_STOPS`) is unchanged: the 25 and 50-stop cases remain over the limit because of the distance matrix, as in the baseline.
