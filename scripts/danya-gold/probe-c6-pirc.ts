import { Chess } from 'chess.js';
import { detectOpeningByOrder } from '../../src/services/openingDetectionService';
import { openingNameForBoard, openingAnnouncementForGame, openingRoadsAhead } from '../../src/services/openingAnnouncement';
import { isWaypointOpening } from '../../src/services/openingIdentity';
import { lastSaidOpening } from '../../src/services/moveThoughtFacts';
for (const h of [['e4','d6'],['e4','d6','d4'],['d4']]) {
  const c = new Chess(); for (const s of h) c.move(s);
  const { det, transposed } = openingNameForBoard(detectOpeningByOrder(h), c.fen(), h.length);
  console.log(h.join(' '), det?.name, transposed, 'waypoint', det ? isWaypointOpening(det.name) : null, 'spoken', lastSaidOpening(h.slice(0,-1)));
  console.log('  ann', openingAnnouncementForGame(det, h, lastSaidOpening(h.slice(0,-1)), 'w', transposed));
  console.log('  roads', JSON.stringify(openingRoadsAhead(h, c.fen(), det && !isWaypointOpening(det.name) ? det.name : null)));
}
