<template>
  <div ref="chart" class="chord-chart"></div>
</template>

<script setup>
import * as d3 from "d3";
import { onMounted, ref } from "vue";

const chart = ref(null);

onMounted(() => {
  // Mocked relationship data for Mar de la Vida OJSC grouped by node type
  // Each number represents the number of relationships between Mar de la Vida OJSC and that entity type
  const entity = "Mar de la Vida OJSC";
  const categories = ["Company", "Person", "Organization", "Vessel", "Location"];
  const connections = [5, 3, 4, 6, 2]; // Replace with real counts later

  // Matrix representation for the chord diagram
  // We include Mar de la Vida OJSC as the first row/column
  const matrix = [
    [0, ...connections], // From Mar de la Vida OJSC to other types
    ...categories.map(() => [0, 0, 0, 0, 0, 0]), // Empty connections between other types for now
  ];

  const labels = [entity, ...categories];
  const colors = d3.scaleOrdinal()
      .domain(labels)
      .range(["#E74C3C", "#3498DB", "#F1C40F", "#2ECC71", "#9B59B6", "#34495E"]);

  const width = 600;
  const height = 600;
  const innerRadius = Math.min(width, height) * 0.4;
  const outerRadius = innerRadius * 1.1;

  const svg = d3
      .select(chart.value)
      .append("svg")
      .attr("width", width)
      .attr("height", height)
      .append("g")
      .attr("transform", `translate(${width / 2},${height / 2})`);

  // Compute the chord layout
  const chord = d3
      .chord()
      .padAngle(0.05)
      .sortSubgroups(d3.descending)(matrix);

  const arc = d3.arc().innerRadius(innerRadius).outerRadius(outerRadius);
  const ribbon = d3.ribbon().radius(innerRadius);

  // Draw outer arcs
  svg
      .append("g")
      .selectAll("path")
      .data(chord.groups)
      .join("path")
      .attr("fill", d => colors(labels[d.index]))
      .attr("stroke", d => d3.rgb(colors(labels[d.index])).darker())
      .attr("d", arc)
      .on("mouseover", (event, d) => {
        d3.select(event.currentTarget).attr("fill", d3.rgb(colors(labels[d.index])).brighter(0.5));
      })
      .on("mouseout", (event, d) => {
        d3.select(event.currentTarget).attr("fill", colors(labels[d.index]));
      });

  // Add labels
  svg
      .append("g")
      .selectAll("text")
      .data(chord.groups)
      .join("text")
      .each(d => (d.angle = (d.startAngle + d.endAngle) / 2))
      .attr("dy", ".35em")
      .attr("transform", d => `
      rotate(${(d.angle * 180) / Math.PI - 90})
      translate(${outerRadius + 10})
      ${d.angle > Math.PI ? "rotate(180)" : ""}
    `)
      .attr("text-anchor", d => (d.angle > Math.PI ? "end" : "start"))
      .text(d => labels[d.index])
      .style("font-size", "13px");

  // Draw chords (the ribbons)
  svg
      .append("g")
      .attr("fill-opacity", 0.75)
      .selectAll("path")
      .data(chord)
      .join("path")
      .attr("d", ribbon)
      .attr("fill", d => colors(labels[d.target.index]))
      .attr("stroke", d => d3.rgb(colors(labels[d.target.index])).darker())
      .on("mouseover", (event, d) => {
        const source = labels[d.source.index];
        const target = labels[d.target.index];
        d3.select(event.currentTarget)
            .attr("fill", d3.rgb(colors(labels[d.target.index])).brighter(0.5));
        d3.select("#tooltip")
            .style("opacity", 1)
            .html(`<strong>${source}</strong> → <strong>${target}</strong>`)
            .style("left", `${event.pageX + 10}px`)
            .style("top", `${event.pageY - 20}px`);
      })
      .on("mouseout", (event, d) => {
        d3.select(event.currentTarget).attr("fill", colors(labels[d.target.index]));
        d3.select("#tooltip").style("opacity", 0);
      });

  // Tooltip div
  d3.select("body")
      .append("div")
      .attr("id", "tooltip")
      .style("position", "absolute")
      .style("text-align", "center")
      .style("padding", "8px")
      .style("font", "12px sans-serif")
      .style("background", "rgba(0,0,0,0.7)")
      .style("color", "#fff")
      .style("border-radius", "4px")
      .style("pointer-events", "none")
      .style("opacity", 0);
});
</script>

<style scoped>
.chord-chart {
  display: flex;
  justify-content: center;
  align-items: center;
}
</style>
