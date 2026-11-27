# Sales map widget

This script renders a choropleth from a host-provided JSON packet. It imports pinned D3 and TopoJSON client releases and loads the contours directly from their public source. The repository contains no report data or credentials.

The embedding page supplies the packet in a script element with id `map-report` and type `application/json`. The packet contains `schema`, `version`, `count`, `revenue`, `margin`, `regions` and `rows`. Schema version 1 accepts tuples consisting of region, customer type, customer, item, row count, revenue and margin. Monetary amounts are integers in kopecks. A packet with no sales has zero totals and an empty array.

The script checks the packet against its totals, shades regions by revenue and opens a region, customer type and customer breakdown. Regions without sales have no navigation handler.

