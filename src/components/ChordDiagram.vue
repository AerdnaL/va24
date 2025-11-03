<template>
  <div ref="chart" class="chord-chart"></div>
</template>

<script setup>
import * as d3 from "d3";
import { onMounted, ref } from "vue";

const chart = ref(null);

onMounted(async () => {
  const entity = "Mar de la Vida OJSC";

  // === Load JSON data ===
  const response = await fetch("public/MC1.json");
  const data = await response.json();
  const nodes = data.nodes || [];
  const links = data.links || [];

  // === Possible node types + fallback ===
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

  // Build node lookup
  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  // Initialize counters
  const countsByType = Object.fromEntries(allTypes.map(t => [t, 0]));

  // Count how many connections this entity has with each type
  for (const link of links) {
    if (link.source === entity || link.target === entity) {
      const otherId = link.source === entity ? link.target : link.source;
      const node = nodeMap.get(otherId);
      const type = node?.type ?? "unknown";
      if (countsByType[type] !== undefined) countsByType[type]++;
      else countsByType["unknown"]++;
    }
  }

  // Filter out empty connection types
  const filteredTypes = allTypes.filter(t => countsByType[t] > 0);
  const connections = filteredTypes.map(t => countsByType[t]);

  // === Build adjacency matrix ===
  const matrix = [
    [0, ...connections],
    ...filteredTypes.map((_, i) => {
      const row = Array(filteredTypes.length + 1).fill(0);
      row[0] = connections[i];
      return row;
    }),
  ];

  const labels = [entity, ...filteredTypes.map(t => t.replace(/_/g, " "))];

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

  // === Chart dimensions ===
  const width = 700;
  const height = 400;
  const margin = 80;
  const radius = Math.min(width, height) / 2 - margin;
  const innerRadius = radius * 0.7;
  const outerRadius = radius * 0.8;

  const svg = d3
      .select(chart.value)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .append("g")
      .attr("transform", `translate(${width / 2}, ${height / 2 + 20})`);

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
      .attr("fill", d => colors(labels[d.index]))
      .attr("stroke", d => d3.rgb(colors(labels[d.index])).darker())
      .attr("d", arc);

  // === Labels ===
  svg
      .append("g")
      .selectAll("text")
      .data(chord.groups)
      .join("text")
      .each(d => (d.angle = (d.startAngle + d.endAngle) / 2))
      .attr("dy", ".35em")
      .attr("transform", d => {
        const rotate = (d.angle * 180) / Math.PI - 90;
        const flip = d.angle > Math.PI ? "rotate(180)" : "";
        const dist = outerRadius + 35;
        return `rotate(${rotate}) translate(${dist}) ${flip}`;
      })
      .attr("text-anchor", d => (d.angle > Math.PI ? "end" : "start"))
      .text(d => labels[d.index])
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
      .attr("fill", d => colors(labels[d.target.index]))
      .attr("stroke", d => d3.rgb(colors(labels[d.target.index])).darker());
});
</script>

<style scoped>
.chord-chart {
  display: flex;
  justify-content: center;
  align-items: center;
  max-height: 600px;
}
</style>
