const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    uniform vec2 angle;
    uniform vec3 projection;
    varying vec3 surfaceNormal;
    varying float boardHeight;

    vec3 rotate(vec3 p) {
        float c = cos(angle.x), s = sin(angle.x);
        p = vec3(c*p.x - s*p.y, s*p.x + c*p.y, p.z);
        c = cos(angle.y);
        s = sin(angle.y);
        return vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z);
    }

    void main() {
        vec3 p = rotate(position);
        gl_Position = vec4(p * projection, 1.0);
        surfaceNormal = rotate(normal);
        boardHeight = position.z;
    }
`;

const fragmentSource = `
    precision mediump float;
    varying vec3 surfaceNormal;
    varying float boardHeight;
    uniform float boardTop;

    void main() {
        vec3 direction = normalize(vec3(-0.35, 0.5, -1.0));
        float diffuse = abs(dot(normalize(surfaceNormal), direction));
        vec3 board = vec3(0.31, 0.57, 0.43);
        vec3 parts = vec3(0.74, 0.76, 0.70);
        vec3 color = mix(board, parts, step(boardTop, boardHeight));
        gl_FragColor = vec4(color * (0.55 + 0.45 * diffuse), 1.0);
    }
`;

function parseStl(buffer) {
    const view = new DataView(buffer);
    const faces = view.getUint32(80, true);
    if (!faces || buffer.byteLength !== 84 + faces * 50) throw new Error("Invalid binary STL");

    const vertices = new Float32Array(faces * 18);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let face = 0; face < faces; face++) {
        const offset = 84 + face * 50;
        for (let point = 0; point < 3; point++) {
            const start = face * 18 + point * 6;
            for (let axis = 0; axis < 3; axis++) {
                const coordinate = view.getFloat32(offset + 12 + point * 12 + axis * 4, true);
                if (!Number.isFinite(coordinate)) throw new Error("Invalid STL coordinate");
                min[axis] = Math.min(min[axis], coordinate);
                max[axis] = Math.max(max[axis], coordinate);
                vertices[start + axis] = coordinate;
                vertices[start + 3 + axis] = view.getFloat32(offset + axis * 4, true);
            }
        }
    }

    const center = min.map((value, axis) => (value + max[axis]) / 2);
    const span = Math.max(...max.map((value, axis) => value - min[axis]));
    if (!span) throw new Error("Empty geometry");
    for (let start = 0; start < vertices.length; start += 6) {
        for (let axis = 0; axis < 3; axis++) {
            vertices[start + axis] = (vertices[start + axis] - center[axis]) / span;
        }
    }
    return { vertices, count: faces * 3, boardTop: (1.7 - center[2]) / span };
}

function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("Shader compilation failed");
    return shader;
}

export async function openPcbViewer(viewer) {
    const response = await fetch("assets/pic18.stl");
    if (!response.ok) throw new Error("PCB export unavailable");
    const { vertices, count, boardTop } = parseStl(await response.arrayBuffer());
    const canvas = viewer.querySelector("canvas");
    const gl = canvas.getContext("webgl");
    if (!gl) throw new Error("WebGL unavailable");

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Shader linking failed");
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    for (const [name, offset] of [["position", 0], ["normal", 12]]) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
    }

    const angle = gl.getUniformLocation(program, "angle");
    const projection = gl.getUniformLocation(program, "projection");
    gl.uniform1f(gl.getUniformLocation(program, "boardTop"), boardTop);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(.13, .16, .14, 1);
    gl.enable(gl.DEPTH_TEST);

    let yaw = -.25;
    let pitch = -.85;
    let zoom = 1;
    let drag;

    function draw() {
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(angle, yaw, pitch);
        gl.uniform3f(projection, 1.43 * zoom * canvas.height / canvas.width, 1.43 * zoom, -.62);
        gl.drawArrays(gl.TRIANGLES, 0, count);
    }

    const actions = {
        left: () => { yaw -= .25; },
        right: () => { yaw += .25; },
        up: () => { pitch -= .25; },
        down: () => { pitch += .25; },
        in: () => { zoom = Math.min(zoom * 1.15, 2.7); },
        out: () => { zoom = Math.max(zoom / 1.15, .55); },
        reset: () => { yaw = -.25; pitch = -.85; zoom = 1; }
    };
    const controls = viewer.querySelector(".model-controls");
    const status = viewer.querySelector("[data-model-status]");

    controls.addEventListener("click", event => {
        const action = actions[event.target.dataset.modelAction];
        if (!action) return;
        action();
        draw();
    });

    canvas.addEventListener("keydown", event => {
        const action = ({
            ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
            "+": "in", "-": "out", Home: "reset"
        })[event.key];
        if (!action) return;
        event.preventDefault();
        actions[action]();
        draw();
    });

    canvas.addEventListener("pointerdown", event => {
        if (drag || event.button !== 0) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
        if (drag?.id !== event.pointerId) return;
        yaw += (event.clientX - drag.x) * .009;
        pitch += (event.clientY - drag.y) * .009;
        drag.x = event.clientX;
        drag.y = event.clientY;
        draw();
    });
    canvas.addEventListener("lostpointercapture", () => { drag = undefined; });
    canvas.addEventListener("webglcontextlost", () => {
        canvas.hidden = true;
        controls.hidden = true;
        viewer.querySelector("img").hidden = false;
        status.textContent = "Interactive rendering stopped. Reload the page to reopen the viewer.";
    });

    draw();
    canvas.hidden = false;
    controls.hidden = false;
    viewer.querySelector("img").hidden = true;
    status.textContent = "KiCad geometry. Drag to orbit or use the arrow keys. Three components have no 3D model in this export.";
    canvas.focus();
}
