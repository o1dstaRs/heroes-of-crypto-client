import type { GridSettings, HoCMath } from "@heroesofcrypto/common";

/** Authored illustration geometry, shared by camera and painting. Engine cells remain a regular square grid. */
export const BATTLEFIELD_ARTWORK = Object.freeze({
    width: 1576,
    height: 1378,
    field: Object.freeze({
        topLeft: Object.freeze({ x: 205, y: 329 }),
        topRight: Object.freeze({ x: 1293, y: 329 }),
        bottomRight: Object.freeze({ x: 1561, y: 1342 }),
        bottomLeft: Object.freeze({ x: 12, y: 1342 }),
    }),
});

/** Narrow bleed removes the bitmap's rounded dark edge from the combat frame. */
export const BATTLEFIELD_HORIZONTAL_OVERSCAN = 1.03;
export const BATTLEFIELD_HORIZONTAL_BIAS = 0.011;

/**
 * Hand-traced centres of the 17x17 painted stone seams in the source artwork (top -> bottom).
 * The floor was painted with deliberate irregularities, so a single perspective transform cannot keep
 * every gameplay edge inside the visible grooves. These points are the visual grid; mechanics stay square.
 */
export const BATTLEFIELD_GRID_ROWS = [
    { y: 331, x: [245, 300, 368, 437, 503, 568, 634, 702, 768, 833, 902, 967, 1030, 1099, 1165, 1229, 1287] },
    { y: 375, x: [236, 292, 361, 432, 499, 565, 631, 701, 768, 834, 904, 970, 1035, 1104, 1171, 1236, 1296] },
    { y: 422, x: [226, 284, 354, 425, 494, 561, 629, 700, 768, 835, 906, 973, 1039, 1110, 1178, 1244, 1306] },
    { y: 471, x: [215, 276, 347, 419, 489, 557, 627, 698, 768, 837, 908, 977, 1045, 1117, 1186, 1253, 1317] },
    { y: 522, x: [204, 266, 339, 412, 483, 553, 624, 696, 768, 838, 910, 980, 1050, 1123, 1193, 1263, 1328] },
    { y: 575, x: [193, 257, 330, 405, 478, 549, 621, 695, 768, 839, 912, 984, 1056, 1130, 1202, 1272, 1339] },
    { y: 630, x: [181, 247, 322, 398, 472, 545, 619, 693, 768, 840, 914, 988, 1061, 1137, 1210, 1282, 1351] },
    { y: 687, x: [168, 237, 313, 391, 466, 541, 616, 691, 767, 842, 917, 992, 1067, 1144, 1219, 1292, 1364] },
    { y: 747, x: [155, 227, 304, 382, 460, 536, 613, 690, 767, 843, 920, 997, 1073, 1152, 1228, 1303, 1377] },
    { y: 810, x: [142, 215, 294, 374, 453, 531, 610, 688, 767, 845, 923, 1001, 1080, 1160, 1238, 1315, 1391] },
    { y: 877, x: [127, 204, 284, 365, 446, 526, 606, 686, 767, 846, 926, 1006, 1087, 1169, 1249, 1328, 1406] },
    { y: 947, x: [112, 191, 273, 356, 439, 520, 603, 683, 767, 848, 930, 1011, 1095, 1178, 1259, 1341, 1421] },
    { y: 1020, x: [96, 178, 262, 346, 431, 515, 599, 681, 767, 850, 934, 1017, 1103, 1188, 1271, 1355, 1438] },
    { y: 1097, x: [80, 165, 249, 336, 423, 509, 595, 679, 767, 852, 938, 1023, 1111, 1198, 1284, 1370, 1455] },
    { y: 1179, x: [62, 151, 237, 325, 415, 502, 591, 677, 767, 854, 942, 1029, 1120, 1208, 1297, 1385, 1474] },
    { y: 1255, x: [45, 137, 225, 315, 407, 496, 587, 674, 767, 855, 947, 1036, 1128, 1218, 1310, 1400, 1491] },
    { y: 1339, x: [27, 122, 212, 304, 399, 490, 583, 672, 767, 858, 952, 1042, 1137, 1229, 1323, 1417, 1510] },
] as const;

/**
 * Project a square-mechanics point through the hand-traced grid painted into the floor texture.
 * Callers in steady render loops may provide `out` to reuse their own point instead of allocating one.
 */
export function projectBattlefieldPoint(point: HoCMath.XY, gs: GridSettings, out?: HoCMath.XY): HoCMath.XY {
    const width = gs.getMaxX() - gs.getMinX();
    const height = gs.getMaxY() - gs.getMinY();
    const columnCount = BATTLEFIELD_GRID_ROWS[0].x.length - 1;
    const rowCount = BATTLEFIELD_GRID_ROWS.length - 1;
    const columnCoordinate = (width > 0 ? (point.x - gs.getMinX()) / width : 0) * columnCount;
    // Logical Y grows upward; artwork rows are stored downward from the top seam.
    const rowCoordinate = (1 - (height > 0 ? (point.y - gs.getMinY()) / height : 0)) * rowCount;
    const columnIndex =
        columnCoordinate <= 0 ? 0 : columnCoordinate >= columnCount ? columnCount - 1 : Math.floor(columnCoordinate);
    const columnFraction = columnCoordinate - columnIndex;
    const rowIndex = rowCoordinate <= 0 ? 0 : rowCoordinate >= rowCount ? rowCount - 1 : Math.floor(rowCoordinate);
    const rowFraction = rowCoordinate - rowIndex;
    const right = BATTLEFIELD_GRID_ROWS[rowIndex];
    const left = BATTLEFIELD_GRID_ROWS[rowIndex + 1];
    const rightX = right.x[columnIndex] + (right.x[columnIndex + 1] - right.x[columnIndex]) * columnFraction;
    const leftX = left.x[columnIndex] + (left.x[columnIndex + 1] - left.x[columnIndex]) * columnFraction;
    const artworkX = rightX + (leftX - rightX) * rowFraction;
    const artworkY = right.y + (left.y - right.y) * rowFraction;
    const field = BATTLEFIELD_ARTWORK.field;
    const fieldWidth = field.bottomRight.x - field.bottomLeft.x;
    const fieldHeight = field.bottomLeft.y - field.topLeft.y;
    const bottomMidX = (field.bottomLeft.x + field.bottomRight.x) * 0.5;
    const worldWidth = width;
    const worldHeight = height;
    const centerX = (gs.getMinX() + gs.getMaxX()) * 0.5 + worldWidth * BATTLEFIELD_HORIZONTAL_BIAS;
    const projected = out ?? { x: 0, y: 0 };
    projected.x = centerX + ((artworkX - bottomMidX) / fieldWidth) * worldWidth * BATTLEFIELD_HORIZONTAL_OVERSCAN;
    projected.y = gs.getMaxY() - ((artworkY - field.topLeft.y) / fieldHeight) * worldHeight;
    return projected;
}
