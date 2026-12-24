import './UI/style.css';
import './UI/menu.css';
import './UI/hud.css';
import './UI/stall.css';
import './UI/pad.css';
import { App } from './Client/app.ts';
import { QUALITY, type QualityName } from './Rendering/renderer.ts';

const ask = new URLSearchParams(location.search), q = ask.get('quality'), app = new App(document.body, q && q in QUALITY ? (q as QualityName) : null);
// ?test gives checks a way in; ?still lets them move time themselves
if (import.meta.env.DEV || ask.has('test')) Object.assign(window, { app });
await app.load(); if (import.meta.env.DEV || ask.has('test')) { Object.defineProperty(window, 'qamal', { get: () => app.client }); Object.assign(window, { __ready: true }); } if (!ask.has('still')) app.run();
