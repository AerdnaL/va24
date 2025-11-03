<template>
  <div ref="chart" class="chord-chart"></div>
</template>

<script setup>
import * as d3 from "d3";
import { onMounted, ref } from "vue";

const chart = ref(null);

onMounted(() => {
  const entity = "Mar de la Vida OJSC";
  const types = ["Company", "Person", "Organization", "Vessel", "Location"];
  const connections = [5, 3, 4, 6, 2];

  const matrix = [
    [0, ...connections],
    ...types.map((_, i) => {
      const row = Array(types.length + 1).fill(0);
      row[0] = connections[i];
      return row;
    })
  ];

  const labels = [entity, ...types];

  const colors = d3.scaleOrdinal()
      .domain(labels)
      .range(["#E74C3C", "#3498DB", "#F1C40F", "#2ECC71", "#9B59B6", "#34495E"]);

  // 🎯 dimensioni più contenute e margini aggiuntivi
  const width = 600;
  const height = 400;   // 👈 altezza ridotta
  const margin = 80;

// raggio più piccolo per adattarsi alla nuova altezza
  const radius = Math.min(width, height) / 2 - margin;
  const innerRadius = radius * 0.7;
  const outerRadius = radius * 0.8;

  const svg = d3.select(chart.value)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .append("g")
      .attr("transform", `translate(${width / 2}, ${height / 2 + 20})`);

  const chord = d3.chord()
      .padAngle(0.05)
      .sortSubgroups(d3.descending)
      .sortChords(d3.descending)(matrix);

  const arc = d3.arc().innerRadius(innerRadius).outerRadius(outerRadius);
  const ribbon = d3.ribbon().radius(innerRadius);

  // === Arcs ===
  svg.append("g")
      .selectAll("path")
      .data(chord.groups)
      .join("path")
      .attr("fill", d => colors(labels[d.index]))
      .attr("stroke", d => d3.rgb(colors(labels[d.index])).darker())
      .attr("d", arc);

  // === Labels ===
  svg.append("g")
      .selectAll("text")
      .data(chord.groups)
      .join("text")
      .each(d => (d.angle = (d.startAngle + d.endAngle) / 2))
      .attr("dy", ".35em")
      .attr("transform", d => {
        const rotate = (d.angle * 180) / Math.PI - 90;
        const flip = d.angle > Math.PI ? "rotate(180)" : "";
        const dist = outerRadius + 15; // distanza extra per allontanare il testo
        return `rotate(${rotate}) translate(${dist}) ${flip}`;
      })
      .attr("text-anchor", d => (d.angle > Math.PI ? "end" : "start"))
      .text(d => labels[d.index])
      .style("font-size", "8px")
      .style("fill", "#222");

  // === Ribbons ===
  svg.append("g")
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
}
</style>
