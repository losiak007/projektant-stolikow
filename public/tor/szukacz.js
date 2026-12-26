// Pomocnik w tle: szuka przebiegów z rozpędem, żeby mapa się nie zacinała. Dostaje siatkę terenu i listę stylów, odsyła po jednym.
import { szukaj } from "./rozped.js";
onmessage = ({ data: { id, s, style } }) => { for (const styl of style) try { postMessage({ id, styl, pkt: szukaj(s, styl) }); } catch (e) { postMessage({ id, styl, blad: e.message }); } };
