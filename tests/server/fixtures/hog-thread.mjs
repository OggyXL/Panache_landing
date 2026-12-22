// A processor thread that keeps allocating: the memory limit must stop it.
const keep = []
for (;;) keep.push(new Array(1e6).fill(Math.random()))
