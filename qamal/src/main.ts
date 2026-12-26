import './UI/style.css';
import './UI/menu.css';
import './UI/hud.css';
import './UI/stall.css';
import './UI/pad.css';
import { App } from './Client/app.ts';
import { held, hold, Logbook } from './Client/logbook.ts';
import { QUALITY, type PictureName } from './Rendering/renderer.ts';

const book = await Logbook.open(() => localStorage, () => sessionStorage, Date.now, held); hold(book.id);
const ask = new URLSearchParams(location.search), q = ask.get('quality'), app = new App(document.body, q && q in QUALITY ? (q as PictureName) : null, book);
// ?test gives checks a way in; ?still lets them move time themselves
if (import.meta.env.DEV || ask.has('test')) Object.assign(window, { app });
await app.start(); if (import.meta.env.DEV || ask.has('test')) { Object.defineProperty(window, 'qamal', { get: () => app.client }); Object.assign(window, { __ready: true }); } if (!ask.has('still')) app.run();
