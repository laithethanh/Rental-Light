# Vietnamese administrative divisions data

`administrative-divisions.json` is derived from the Open Admin Data Vietnam
administrative divisions dataset:

- Source: https://github.com/open-admin-data/vietnam-administrative-divisions
- Files: `data/all-province.json`, `data/all-ward.json`
- License: CC-BY-4.0
- Snapshot: 34 provinces/cities and 3,321 communes/wards (2-level model)
- Transformation: kept province/ward names and centroid coordinates (`geo.lat`,
  `geo.lon`), grouped wards by province, removed codes and unrelated fields.

The dataset is used by the public regions catalog API and by the development
seed script. Coordinates are administrative centroids, not exact addresses.
