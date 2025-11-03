<template>
  <div class="chord-container">
    <!-- Dropdown selector -->
    <div class="controls">
      <label for="entity-select">Select entity:</label>
      <select id="entity-select" v-model="selectedEntity" @change="updateChord">
        <option v-for="ent in entities" :key="ent" :value="ent">{{ ent }}</option>
      </select>
    </div>

    <!-- Chord diagram -->
    <div ref="chart" class="chord-chart"></div>
  </div>
</template>

<script setup>
import * as d3 from "d3";
import { onMounted, ref } from "vue";

const chart = ref(null);
const dataRef = ref(null);
const selectedEntity = ref("Mar de la Vida OJSC");

// Entities of interest
const entities = [
  "Mar de la Vida OJSC",
  "979893388",
  "Oceanfront Oasis Inc Carriers",
  "8327",
];

// All possible node types (plus fallback)
const allTypes = [
  "person",
  "organization",
  "company",
  "political_organization",
  "location",
  "vessel",
  "event",
  "movement",
  "unknown",
];

onMounted(async () => {
  try {
    console.log("Fetching MC1.json...");
    const response = await fetch("/MC1.json"); // ✅ Correct path
    if (!response.ok) throw new Error("Failed to load MC1.json");
    const data = await response.json();
    // After: const data = await response.json();
    data.nodes = data.nodes.map(n => ({ ...n, id: String(n.id) }));

    data.links = data.links.map(l => ({
      source: String(
          typeof l.source === "object" ? l.source.id : l.source
      ),
      target: String(
          typeof l.target === "object" ? l.target.id : l.target
      ),
    }));

    console.log("MC1.json loaded:", data);
    dataRef.value = data;
    renderChord(selectedEntity.value);
  } catch (err) {
    console.error("Error loading dataset:", err);
  }
});

function updateChord() {
  d3.select(chart.value).selectAll("*").remove();
  renderChord(selectedEntity.value);
}

function renderChord(entity) {
  const data = dataRef.value;
  if (!data) return;

  const nodes = data.nodes || [];
  const links = data.links || [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  console.log("Rendering entity:", entity);
  console.log("Example link:", links[0]);
  console.log("Example node:", nodes[0]);

  if (!nodeMap.has(entity)) {
    console.warn(`Entity "${entity}" not found in nodes`);
  }

  const countsByType = Object.fromEntries(allTypes.map((t) => [t, 0]));
  let connectionCount = 0;

  for (const link of links) {
    const source = typeof link.source === "object" ? link.source.id : link.source;
    const target = typeof link.target === "object" ? link.target.id : link.target;

    if (source === entity || target === entity) {
      const otherId = source === entity ? target : source;
      const node = nodeMap.get(otherId);
      const type = node?.type ?? "unknown";
      if (countsByType[type] !== undefined) countsByType[type]++;
      else countsByType["unknown"]++;
      connectionCount++;
    }
  }

  console.log(`Found ${connectionCount} direct connections for ${entity}`);
  console.log("Connection counts:", countsByType);

  const filteredTypes = allTypes.filter(t => countsByType[t] > 0);
  const connections = filteredTypes.map(t => countsByType[t]);


  if (filteredTypes.length === 0) {
    console.warn(`No connections found for ${entity}`);
    return;
  }

  const matrix = [
    [0, ...connections],
    ...filteredTypes.map((_, i) => {
      const row = Array(filteredTypes.length + 1).fill(0);
      row[0] = connections[i];
      return row;
    }),
  ];

  const labels = [entity, ...filteredTypes.map((t) => t.replace(/_/g, " "))];

  const colors = d3
      .scaleOrdinal()
      .domain(labels)
      .range([
        "#E74C3C",
        "#F1C40F",
        "#3498DB",
        "#2ECC71",
        "#9B59B6",
        "#1ABC9C",
        "#E67E22",
        "#8E44AD",
        "#95A5A6",
        "#34495E",
      ]);

// ✅ wider viewBox and safer radius math
  const width = 800;
  const height = 600;
  const radius = Math.min(width, height) / 2 - 40;
  const innerRadius = radius * 0.7;
  const outerRadius = radius * 0.85;

  const svg = d3
      .select(chart.value)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .append("g")
      // center the drawing area perfectly
      .attr("transform", `translate(${width / 2}, ${height / 2})`);


  const chord = d3
      .chord()
      .padAngle(0.04)
      .sortSubgroups(d3.descending)
      .sortChords(d3.descending)(matrix);

  const arc = d3.arc().innerRadius(innerRadius).outerRadius(outerRadius);
  const ribbon = d3.ribbon().radius(innerRadius);

  // === Arcs ===
  svg
      .append("g")
      .selectAll("path")
      .data(chord.groups)
      .join("path")
      .attr("fill", (d) => colors(labels[d.index]))
      .attr("stroke", (d) => d3.rgb(colors(labels[d.index])).darker())
      .attr("d", arc);

  // === Labels ===
  svg
      .append("g")
      .selectAll("text")
      .data(chord.groups)
      .join("text")
      .each((d) => (d.angle = (d.startAngle + d.endAngle) / 2))
      .attr("dy", ".35em")
      .attr("transform", (d) => {
        const rotate = (d.angle * 180) / Math.PI - 90;
        const flip = d.angle > Math.PI ? "rotate(180)" : "";
        const dist = outerRadius + 35;
        return `rotate(${rotate}) translate(${dist}) ${flip}`;
      })
      .attr("text-anchor", (d) => (d.angle > Math.PI ? "end" : "start"))
      .text((d) => labels[d.index])
      .style("font-size", "12px")
      .style("fill", "#222");

  // === Ribbons ===
  svg
      .append("g")
      .attr("fill-opacity", 0.75)
      .selectAll("path")
      .data(chord)
      .join("path")
      .attr("d", ribbon)
      .attr("fill", (d) => colors(labels[d.target.index]))
      .attr("stroke", (d) => d3.rgb(colors(labels[d.target.index])).darker());
}
</script>

<style scoped>
.chord-container {
  position: relative;
  width: 100%;
  max-width: 700px;   /* 👈 limite massimo in larghezza */
  margin: 0 auto;
}

.controls {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
  font-family: sans-serif;
  position: relative;
  z-index: 10;        /* ensure dropdown is above the SVG */
  margin-bottom: 1rem;
}

select {
  padding: 5px 8px;
  border-radius: 4px;
  border: 1px solid #ccc;
  font-size: 14px;
}

.chord-chart {
  display: flex;
  justify-content: center;
  align-items: center;
  max-height: 600px;
  position: relative;
  z-index: 1;
  width: 100%;
  overflow: visible;  /* allow labels outside SVG */
}

.chord-chart svg {
  width: 100%;        /* si adatta al container */
  height: auto;       /* mantiene il rapporto */
  max-height: 400px;  /* 👈 controlla l’altezza visiva */
  object-fit: contain;
}
</style>
