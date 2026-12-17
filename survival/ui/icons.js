// Shared silhouettes for the loadout, the first-person HUD and touch controls.
// Filled negative space keeps the centre readable at 24 px and while dimmed.
const ABILITY_GLYPHS={
    hook:[
        'M36 2 18 8l5 4-8 8 5 5 8-8 4 5 6-18zm-4 6-3 6-3-3z M12 21l7 7-4 4-7-7zm-4 7 3 3-4 4a3 3 0 1 0 4 4l9-9q7-7 13-1 6 6-2 13l-3-3q5-4 2-7t-7 1l-9 9A7 7 0 0 1 4 32z M37 23l7-7-2 9-6 5-2-3z'
    ],
    skill:[
        // Slipstream, first aid, magazine, field repair.
        'M2 11h22l9 13-15 13H7l16-13-5-8z M28 10h8l9 14-16 14h-7l16-14z M3 21h15l-5 5H6z M2 29h8l-5 4z',
        'M17 5h14v12h12v14H31v12H17V31H5V17h12z M7 25h11l3-7 5 13 3-6h12v-3H27l-1 2-5-13-5 11H7z',
        'M5 29V15l5-7 5 7v14z M19 29V11l5-8 5 8v18z M33 29V15l5-7 5 7v14z M3 32h42v8l-5 3H8l-5-3zm9 3v4h24v-4z',
        'M28 4a12 12 0 0 0-9 16L4 35a6 6 0 0 0 9 9l15-15a12 12 0 0 0 15-16l-8 8-7-2-2-7 8-8zm-17 32a3 3 0 1 1-.1 0z M8 3h5v5h5v5h-5v5H8v-5H3V8h5z M35 31h4v5h5v4h-5v5h-4v-5h-5v-4h5z',
        // Concussion shell, armour, repulse, quadcopter.
        'M24 1l4 13 13-7-7 13 13 4-13 4 7 13-13-7-4 13-4-13-13 7 7-13-13-4 13-4L7 7l13 7z M24 15l-9 9 9 9 9-9z M24 20l4 4-4 4-4-4z',
        'M24 2 43 9l-2 15q-2 12-17 22Q9 36 7 24L5 9z M24 8 11 13l2 12q2 7 11 14 9-7 11-14l2-12z M24 12l9 4-2 9-7 9z',
        'M21 7h6l1 21-4 7-4-7z M13 12h4v11l-7 4-7-4V13h4v6l3 2 3-2z M31 12h4v7l3 2 3-2v-6h4v10l-7 4-7-4z M16 27l2 5Q5 35 24 40q19-5 6-8l2-5q28 9-8 18-36-9-8-18z',
        'M2 6h16l-3 4H5z M30 6h16l-3 4H33z M8 12h5v4l6 3h10l6-3v-4h5v7l-7 4v6l7 3v4h-5l-7-4h-8l-7 4H8v-4l7-3v-6l-7-4z M24 21a4 4 0 1 0 .1 0z M5 39h10l3 4H2z M33 39h10l3 4H30z'
    ],
    ult:[
        // A harpoon breaching a wave, winged cross, arc coil, guided stars.
        'M45 3 20 10l8 5L9 39l24-19 5 8z M21 15 5 25l8-9-9 2Q13 8 21 15z M5 30l12-6L1 41z M42 28q-8 4-8 11l-4-10-10 8 1-4L8 46q13-6 21-2 9 3 16-10l-8 4z',
        'M20 6h8v9h9v8h-9v9h-8v-9h-9v-8h9z M1 9l14 3-7 1v13l8 1 2 7Q4 29 1 9z M47 9l-14 3 7 1v13l-8 1-2 7Q44 29 47 9z M6 29l13 7 5 9Q11 40 6 29z M42 29l-13 7-5 9q13-5 18-16z',
        'M29 1 10 28h12l-4 19 20-28H26z M20 7Q4 10 3 25l6-5-1 3z M4 30q2 9 12 12l2-9-4 2-3-5z M32 6l-2 9 4-2 3 4h7Q42 9 32 6z M44 23l-6 5 1-3-12 16q16-3 17-18z',
        'M26 4l4 10 11 4-11 4-4 11-4-11-11-4 11-4z M11 23l3 6 7 3-7 2-3 8-3-8-7-2 7-3z M38 25l2 4 6 2-6 2-2 6-2-6-5-2 5-2z M39 3l1 4 4 1-4 2-1 4-2-4-4-2 4-1z M17 45l5-9 5 1z M27 46l5-12 3 3z'
    ]
};
function abilityIcon(kind,index=0) {
    return `<svg aria-hidden="true" viewBox="0 0 48 48" fill="currentColor" fill-rule="evenodd"><path d="${ABILITY_GLYPHS[kind][index]}"/></svg>`;
}
