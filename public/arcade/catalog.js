import { ARCADE } from '../world/game/arcade-core.js'

// The street and the bar share one game list. The order pairs machines on
// opposite walls, starting at the entrance.
const hardware = {
  'borough-gp': ['wheel', 'road', 'slope'],
  overtime: ['ball', 'pitch', 'arch'],
  'block-party-brawl': ['solo', 'sound', 'steps'],
  dockyard: ['keys', 'sail', 'curve'],
  'signal-lost': ['sticks', 'signal', 'spines'],
  'dead-wax': ['mix', 'vinyl', 'sweep'],
}

export const catalog = {
  title: 'Willow Place',
  decor: {
    posters: ['rain', 'kobe', 'club', 'carp', 'asakusa', 'takashimaya'],
    memorabilia: ['vinyl', 'boombox', 'camera', 'tapes', 'headphones', 'trophy', 'gamepad', 'pocket'],
  },
  projects: ARCADE.map(({ id, name, color, description }) => {
    const [controls, crown, profile] = hardware[id]
    return { id, title: name, color, swatch: color, description, kind: 'game', local: true,
      clip: id === 'borough-gp' ? '/arcade/screens/borough-gp.mp4' : undefined,
      controls, crown, profile, poster: '/arcade/screens/' + id + '.webp' }
  }),
}
