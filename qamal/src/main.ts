import { Client } from './Client/client.ts';
import { loadAssets } from './Client/assets.ts';
import { Controls } from './Input/controls.ts';
import { GameRenderer, QUALITY } from './Rendering/renderer.ts';
const canvas = document.getElementById('view') as HTMLCanvasElement, g = new GameRenderer(canvas, { ...QUALITY[(new URLSearchParams(location.search).get('quality') ?? 'high') as 'high'] });
const assets = await loadAssets(g, 'sarai', import.meta.env.BASE_URL, (s, k) => console.log(s, k.toFixed(2)));
const client = new Client(g, assets, new Controls(), ['qasqyr', 'tulki', 'qanjar']);
Object.assign(window, { qamal: client, __ready: true });
