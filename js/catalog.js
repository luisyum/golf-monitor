// Datos fijos: palos, campos, juegos y nombres de vistas.
import { YD } from './units.js';

const yards = (list) => list.map(([d, z]) => [d * YD, z]);

export const CLUBS = [
  { id: 'D', n: 'Driver', smash: 1.48, launch: 12, spin: 2600, loft: 10.5 },
  { id: '3W', n: 'Madera 3', smash: 1.46, launch: 11, spin: 3600, loft: 15 },
  { id: '5i', n: 'Hierro 5', smash: 1.38, launch: 13, spin: 5300, loft: 24 },
  { id: '7i', n: 'Hierro 7', smash: 1.33, launch: 16, spin: 7000, loft: 31 },
  { id: '9i', n: 'Hierro 9', smash: 1.28, launch: 21, spin: 8600, loft: 40 },
  { id: 'PW', n: 'Pitching wedge', smash: 1.24, launch: 25, spin: 9300, loft: 46 },
  { id: 'SW', n: 'Sand wedge', smash: 1.18, launch: 32, spin: 10000, loft: 56 },
  { id: 'LW', n: 'Lob wedge', smash: 1.12, launch: 38, spin: 10500, loft: 60 }
];

export const COURSES = [
  { id: 'range', n: 'Campo de prácticas', d: 'Calle abierta con banderas cada 50 yardas.', sky: ['#5fb0e8', '#cbe8f5'], grass: ['#3f9b4b', '#358a41'], targets: yards([[50, -8], [100, 6], [150, -4], [200, 8], [250, 0]]), trees: true, water: null },
  { id: 'chip', n: 'Zona de chipping', d: 'Green corto, banderas a 10, 20 y 30 yardas, bunker adelante.', sky: ['#7cc3ea', '#e2f2fa'], grass: ['#4daa55', '#44994b'], targets: yards([[10, -2], [20, 3], [30, -1]]), trees: true, bunker: [16, -6, 4], water: null },
  { id: 'island', n: 'Green isla', d: 'Par 3 de 140 yardas sobre el agua.', sky: ['#f6a35c', '#ffe2b8'], grass: ['#3c9447', '#347f3d'], targets: yards([[140, 0]]), trees: true, water: [60, 170] },
  { id: 'indoor', n: 'Simulador interior', d: 'Sala oscura con luces. El dibujo no mide por sí solo.', sky: ['#0b1530', '#22305a'], grass: ['#1f6b3a', '#1a5b31'], targets: yards([[100, 0], [175, 0], [250, 0]]), trees: false, water: null, night: true }
];

export const GAMES = [
  { id: 'free', n: 'Práctica libre', d: 'Mira los números de cada golpe. No suma puntos.' },
  { id: 'pin', n: 'Más cerca del hoyo', d: 'La bandera cambia de lugar. 10 puntos a menos de 2 yd, 5 a menos de 5 yd y 2 a menos de 10 yd.' },
  { id: 'target', n: 'Diana de distancia', d: 'Anillos en un green: 25, 15, 10 o 5 puntos según la distancia al centro.' },
  { id: 'ladder', n: 'Escalera de chipping', d: '10, 20 y 30 yardas, en ese orden. Avanza si la bola queda a menos de 3 yardas.' },
  { id: 'speed', n: 'Reto de velocidad', d: 'Sin bola. Gana el swing más rápido. Sirve en la casa.' },
  { id: 'tempo', n: 'Ritmo 3:1', d: 'La subida debería durar cerca de tres veces la bajada. Se mide con la cámara o con un video.' }
];

export const VIEW_NAMES = { field: 'Desde atrás', aerial: 'Desde arriba', screen: 'Pantalla', ar: 'Sobre la cámara' };
export const DEFAULT_CLUB = '7i';

const byId = (list, id) => list.find((item) => item.id === id);
export const findClub = (id) => byId(CLUBS, id) || byId(CLUBS, DEFAULT_CLUB);
export const findCourse = (id) => byId(COURSES, id) || COURSES[0];
export const findGame = (id) => byId(GAMES, id) || GAMES[0];
