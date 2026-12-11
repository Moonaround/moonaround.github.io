"use strict";

const pages = new Map(Array.from(document.querySelectorAll("[data-page]"), page => [page.id, page]));
const categoryFor = {
    eco: "engineering", gantry: "engineering", embedded: "engineering", piano: "museum"
};
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function showPage(moveFocus) {
    const id = location.hash.slice(1);
    const active = pages.get(id) || pages.get("home");
    const heading = active.querySelector("h1");
    for (const page of pages.values()) {
        page.hidden = page !== active;
    }

    for (const link of document.querySelectorAll("nav a[href^='#']")) {
        const destination = link.hash.slice(1);
        if (destination === active.id || destination === categoryFor[active.id]) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    }

    document.title = active.id === "home" ? "Ah-Pan. · Jap Ja Mun Pan" : heading.textContent + " · Ah-Pan.";
    if (moveFocus) {
        window.scrollTo(0, 0);
        heading.focus({ preventScroll: true });
    }
}

showPage(false);
window.addEventListener("hashchange", () => showPage(true));
document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    document.querySelector("[data-page]:not([hidden]) h1").focus();
});

const track = document.querySelector(".carousel-track");
const cards = Array.from(track.children);
const dots = Array.from(document.querySelectorAll(".carousel-dots button"));
const narrowCarousel = matchMedia("(max-width: 840px)");
let featured = 0;
let scrollTimer;

function setFeatured(index) {
    featured = (index + cards.length) % cards.length;
    dots.forEach((dot, position) => dot.setAttribute("aria-current", String(position === featured)));
}

function selectProject(index, smooth = true) {
    setFeatured(index);
    if (narrowCarousel.matches) {
        const left = cards[featured].offsetLeft - cards[0].offsetLeft;
        track.scrollTo({ left, behavior: smooth && !reducedMotion.matches ? "smooth" : "instant" });
        return;
    }
    track.replaceChildren(...cards.slice(featured), ...cards.slice(0, featured));
}

track.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
        if (!narrowCarousel.matches || !track.clientWidth) return;
        const offsets = cards.map(card => Math.abs(card.offsetLeft - cards[0].offsetLeft - track.scrollLeft));
        setFeatured(offsets.indexOf(Math.min(...offsets)));
    }, 100);
}, { passive: true });

narrowCarousel.addEventListener("change", () => {
    if (narrowCarousel.matches) track.replaceChildren(...cards);
    selectProject(featured, false);
});
document.querySelector(".carousel-prev").addEventListener("click", () => selectProject(featured - 1));
document.querySelector(".carousel-next").addEventListener("click", () => selectProject(featured + 1));
dots.forEach((dot, index) => dot.addEventListener("click", () => selectProject(index)));

const keyboard = document.querySelector("#keyboard");
const pianoStatus = document.querySelector("#piano-status");
const notes = [
    ["C4", "A", 60], ["D4", "S", 62], ["E4", "D", 64], ["F4", "F", 65],
    ["G4", "G", 67], ["A4", "H", 69], ["B4", "J", 71], ["C5", "K", 72],
    ["C♯4", "W", 61, 1], ["E♭4", "E", 63, 2], ["G♭4", "T", 66, 4],
    ["A♭4", "Y", 68, 5], ["B♭4", "U", 70, 6]
];
const noteButtons = new Map();
const highlights = new WeakMap();
let audio;

function playTone(midi, volume = .12, at = audio.currentTime, output = audio.destination) {
    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(.001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + .009);
    envelope.gain.exponentialRampToValueAtTime(.001, at + .72);
    envelope.connect(output);

    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const tone = audio.createOscillator();
    tone.type = "triangle";
    tone.frequency.value = frequency;
    tone.connect(envelope);
    tone.start(at);
    tone.stop(at + .75);
}

async function prepareAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error("Web Audio unavailable");
    audio ||= new Context();
    if (audio.state !== "running") await audio.resume();
}

async function playPianoNote(button) {
    try {
        await prepareAudio();
        playTone(Number(button.dataset.midi));
        pianoStatus.textContent = button.dataset.note;
        button.classList.add("is-playing");
        clearTimeout(highlights.get(button));
        highlights.set(button, setTimeout(() => button.classList.remove("is-playing"), 240));
    } catch {
        pianoStatus.textContent = "Piano audio is unavailable in this browser.";
    }
}

for (const [name, key, midi, blackPosition] of notes) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = blackPosition ? "black" : "white";
    if (blackPosition) button.style.setProperty("--key-left", (blackPosition * 12.5) + "%");
    button.dataset.midi = midi;
    button.dataset.note = name;
    const label = document.createElement("span");
    label.textContent = name.slice(0, -1);
    const shortcut = document.createElement("kbd");
    shortcut.textContent = key;
    button.append(label, shortcut);
    button.setAttribute("aria-label", name + ", keyboard " + key);
    button.addEventListener("click", () => playPianoNote(button));
    keyboard.append(button);
    noteButtons.set(key, button);
}

document.addEventListener("keydown", event => {
    if (pages.get("piano").hidden || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const button = noteButtons.get(event.key.toUpperCase());
    if (!button) return;
    event.preventDefault();
    playPianoNote(button);
});

const chordExamples = {
    C7: { label: "C7 · C, E, G, B♭", keys: [60, 64, 67, 70], bass: 48 },
    F7: { label: "F7 · F, A, C, E♭", keys: [63, 65, 69, 72], bass: 41 },
    G7: { label: "G7 · G, B, D, F", keys: [62, 65, 67, 71], bass: 43 },
    Dm7: { label: "Dm7 · D, F, A, C", keys: [62, 65, 69, 72], bass: 50 },
    Cmaj7: { label: "Cmaj7 · C, E, G, B", keys: [60, 64, 67, 71], bass: 48 },
    Gm7: { label: "Gm7 · G, B♭, D, F", keys: [62, 65, 67, 70], bass: 43 },
    Fmaj7: { label: "Fmaj7 · F, A, C, E", keys: [64, 65, 69, 72], bass: 41 },
    Cm7: { label: "Cm7 · C, E♭, G, B♭", keys: [60, 63, 67, 70], bass: 48 }
};

const keyByMidi = new Map(Array.from(noteButtons.values(), key => [Number(key.dataset.midi), key]));
const bars = [...document.querySelectorAll(".blues-grid li")];
const progressions = new Map(Array.from(document.querySelectorAll("[data-progression]"), list => [
    list.dataset.progression, Array.from(list.querySelectorAll(".chord-step"))
]));
const guideColumns = document.querySelectorAll("[data-voice-chord]");
const pianoPage = pages.get("piano");
const exerciseStatus = document.querySelector("#exercise-status");
const stopButton = document.querySelector("#stop-exercise");
let currentExercise;

function noteName(midi) {
    return keyByMidi.get(midi).dataset.note;
}

function addChordDiagram(button) {
    const chord = chordExamples[button.dataset.exercise];
    const diagram = document.createElement("span");
    diagram.className = "mini-keyboard";
    diagram.setAttribute("aria-hidden", "true");

    for (const [, , midi, blackPosition] of notes) {
        const key = document.createElement("span");
        key.className = blackPosition ? "mini-black" : "mini-white";
        if (blackPosition) key.style.setProperty("--key-left", (blackPosition * 12.5) + "%");
        key.classList.toggle("mini-sounded", chord.keys.includes(midi));
        diagram.append(key);
    }

    const labels = document.createElement("span");
    labels.className = "chord-keys";
    labels.textContent = chord.keys.map(midi => noteName(midi).slice(0, -1)).join(" · ");
    button.append(diagram, labels);
}

for (const cards of progressions.values()) cards.forEach(addChordDiagram);

bars.forEach((bar, index) => {
    const chord = bar.textContent;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.exercise = chord;
    button.dataset.bar = index;
    button.setAttribute("aria-label", "Bar " + (index + 1) + ", " + chord);
    const number = document.createElement("span");
    number.textContent = index + 1;
    const name = document.createElement("strong");
    name.textContent = chord;
    const beats = document.createElement("span");
    beats.className = "bar-beats";
    beats.setAttribute("aria-hidden", "true");
    for (let beat = 1; beat <= 4; beat++) {
        const dot = document.createElement("i");
        beats.append(dot);
    }
    button.append(number, name, beats);
    bar.replaceChildren(button);
});

function chordStep(chord, duration, progression) {
    return { ...chordExamples[chord], chord, duration, progression };
}

function makeExercise(button) {
    const name = button.dataset.exercise;
    if (progressions.has(name)) {
        const cards = progressions.get(name);
        return cards.map((card, index) => chordStep(
            card.dataset.exercise, index === cards.length - 1 ? 2 : 1.4, name
        ));
    }

    switch (name) {
        case "scale":
            return [60, 63, 65, 66, 67, 70, 72].map(key => ({
                label: noteName(key), keys: [key], duration: .42
            }));
        case "riff":
            return [
                [60, .32], [63, .32], [65, .16], [66, .16], [67, .64], [65, .32], [63, .32], [60, .64]
            ].map(([key, duration]) => ({ label: noteName(key), keys: [key], duration }));
        case "blues":
            return bars.map((bar, index) => ({
                ...chordStep(bar.firstElementChild.dataset.exercise, 2.4), bar: index, backing: true
            }));
        case "guide":
            return [
                { label: "Dm7 guide tones · F and C", keys: [65, 72], duration: 1.4, chord: "Dm7", progression: "jazz" },
                { label: "G7 guide tones · F and B", keys: [65, 71], duration: 1.4, chord: "G7", progression: "jazz" },
                { label: "Cmaj7 guide tones · E and B", keys: [64, 71], duration: 2, chord: "Cmaj7", progression: "jazz" }
            ];
        default: {
            const progression = button.closest("[data-progression]")?.dataset.progression;
            const step = chordStep(name, 1.2, progression);
            if (button.dataset.bar !== undefined) step.bar = Number(button.dataset.bar);
            return [step];
        }
    }
}

function setCurrentStep(element, active) {
    if (active) element.setAttribute("aria-current", "step");
    else element.removeAttribute("aria-current");
}

function showExerciseStep(step) {
    for (const [midi, key] of keyByMidi) {
        key.classList.toggle("is-guide", step?.keys.includes(midi) ?? false);
    }
    bars.forEach((bar, index) => {
        setCurrentStep(bar, index === step?.bar);
        delete bar.dataset.beat;
    });
    for (const [name, cards] of progressions) {
        for (const card of cards) {
            setCurrentStep(card.parentElement, name === step?.progression && card.dataset.exercise === step.chord);
        }
    }
    for (const cell of guideColumns) {
        cell.classList.toggle("is-guide-column", step?.progression === "jazz" && cell.dataset.voiceChord === step.chord);
    }
    if (step) {
        exerciseStatus.textContent = step.bar === undefined ? step.label : "Bar " + (step.bar + 1) + " · " + step.label;
    }
}

function stopExercise(message = "Choose a chord or an exercise to hear it.") {
    if (!currentExercise) return;
    for (const timer of currentExercise.timers) clearTimeout(timer);
    currentExercise.output?.disconnect();
    delete currentExercise.button.dataset.playing;
    currentExercise.button.setAttribute("aria-pressed", "false");
    currentExercise = undefined;
    stopButton.disabled = true;
    showExerciseStep();
    exerciseStatus.textContent = message;
}

for (const button of pianoPage.querySelectorAll("[data-exercise]")) button.setAttribute("aria-pressed", "false");
stopButton.addEventListener("click", () => stopExercise("Stopped."));

pianoPage.addEventListener("click", async event => {
    const button = event.target.closest("[data-exercise]");
    if (!button) return;
    if (currentExercise?.button === button) {
        stopExercise("Stopped.");
        return;
    }

    stopExercise();
    const exercise = { button, timers: [] };
    currentExercise = exercise;
    button.dataset.playing = "";
    button.setAttribute("aria-pressed", "true");
    stopButton.disabled = false;

    try {
        await prepareAudio();
        if (currentExercise !== exercise) return;

        exercise.output = audio.createGain();
        exercise.output.connect(audio.destination);
        const start = audio.currentTime + .045;
        let elapsed = 0;

        for (const step of makeExercise(button)) {
            if (step.bass) playTone(step.bass, .065, start + elapsed, exercise.output);
            for (const midi of step.keys) {
                const volume = step.keys.length === 1 ? .12 : .047;
                playTone(midi, volume, start + elapsed, exercise.output);
                if (step.backing) playTone(midi, .042, start + elapsed + 1.2, exercise.output);
            }
            exercise.timers.push(setTimeout(() => showExerciseStep(step), (elapsed + .045) * 1000));
            if (step.backing) {
                const bar = bars[step.bar];
                const beatDuration = step.duration / 4;
                for (let beat = 0; beat < 4; beat++) {
                    const delay = (elapsed + beat * beatDuration + .045) * 1000;
                    exercise.timers.push(setTimeout(() => { bar.dataset.beat = beat + 1; }, delay));
                }
            }
            elapsed += step.duration;
        }
        exercise.timers.push(setTimeout(() => stopExercise("Finished. Try it on the keyboard."), (elapsed + .36) * 1000));
    } catch {
        if (currentExercise === exercise) stopExercise("Lesson audio is unavailable in this browser.");
    }
});

window.addEventListener("hashchange", () => {
    if (pianoPage.hidden) stopExercise();
});

const musicToggle = document.querySelector("#music-toggle");
const arpeggios = [
    [60, 64, 67, 72, 76], [60, 62, 69, 74, 77],
    [59, 62, 67, 74, 77], [60, 64, 67, 72, 76]
];
let musicTimer;
let musicOutput;
let arpeggioIndex = 0;

function playArpeggio() {
    const chord = arpeggios[arpeggioIndex++ % arpeggios.length];
    const pattern = [0, 1, 2, 3, 4, 2, 3, 4];
    pattern.forEach((note, index) => playTone(chord[note], .038, audio.currentTime + index * .23, musicOutput));
}

musicToggle.addEventListener("click", async () => {
    if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = undefined;
        musicOutput.disconnect();
        musicToggle.setAttribute("aria-pressed", "false");
        return;
    }

    musicToggle.disabled = true;
    try {
        await prepareAudio();
        musicOutput = audio.createGain();
        musicOutput.connect(audio.destination);
        playArpeggio();
        musicTimer = setInterval(playArpeggio, 1840);
        musicToggle.setAttribute("aria-pressed", "true");
    } catch {
        musicToggle.textContent = "Sound unavailable";
    } finally {
        musicToggle.disabled = false;
    }
});

const chessBoard = document.querySelector("#chess-board");
const chessStatus = document.querySelector("#chess-status");
const pieces = {
    h8: ["♚", "black king"], f6: ["♔", "white king"], e7: ["♕", "white queen"]
};
const squares = new Map();
let selected = false;
let solved = false;

function updateChess() {
    const position = solved ? { ...pieces, e7: null, g7: pieces.e7 } : pieces;
    for (const [square, button] of squares) {
        const [symbol, name] = position[square] || ["", "empty"];
        button.textContent = symbol;
        button.setAttribute("aria-label", square + ", " + name);
        button.setAttribute("aria-pressed", String(selected && square === "e7"));
    }
}

function chooseSquare(square) {
    if (solved) return;
    if (square === "e7") {
        selected = !selected;
        chessStatus.textContent = selected ? "Queen selected. Choose a destination." : "Queen deselected.";
    } else if (selected && square === "g7") {
        solved = true;
        selected = false;
        chessStatus.textContent = "Checkmate. Qg7#.";
    } else {
        chessStatus.textContent = selected ? "That square doesn't give mate. Try another." : "Select the white queen on e7.";
    }
    updateChess();
}

for (let rank = 8; rank >= 1; rank--) {
    for (let file = 0; file < 8; file++) {
        const name = "abcdefgh"[file] + rank;
        const button = document.createElement("button");
        button.type = "button";
        button.classList.toggle("dark", (rank + file) % 2 === 1);
        button.addEventListener("click", () => chooseSquare(name));
        chessBoard.append(button);
        squares.set(name, button);
    }
}

document.querySelector("#reset-chess").addEventListener("click", () => {
    selected = false;
    solved = false;
    chessStatus.textContent = "Puzzle reset.";
    updateChess();
});
updateChess();

const modelButton = document.querySelector("#open-model");
const modelStatus = document.querySelector("[data-model-status]");
modelButton.addEventListener("click", async () => {
    modelButton.disabled = true;
    modelStatus.textContent = "Loading KiCad geometry…";
    try {
        const { openPcbViewer } = await import("./pcb-viewer.js");
        await openPcbViewer(modelButton.closest(".model"));
        modelButton.hidden = true;
    } catch {
        modelStatus.textContent = "The 3D viewer couldn't load. The project board image is available above.";
    } finally {
        modelButton.disabled = false;
    }
});
