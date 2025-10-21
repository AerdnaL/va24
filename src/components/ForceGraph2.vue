<template>
  <div ref="graphContainer" class="force-graph"></div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "ForceGraph2",
  data() {
    return {
      datasetUrl: "public/MC3lite.json", // Assicurati che il percorso sia corretto
      width: 800,
      height: 600,
    };
  },
  methods: {
    createForceGraph(data) {
      const links = data.links.map(d => Object.create(d));
      const nodes = data.nodes.map(d => Object.create(d));

      const svg = d3.select(this.$refs.graphContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height);

      const simulation = d3.forceSimulation(nodes)
          .force("link", d3.forceLink(links).id(d => d.id))
          .force("charge", d3.forceManyBody())
          .force("center", d3.forceCenter(this.width / 2, this.height / 2));

      const link = svg.append("g")
          .attr("stroke", "#999")
          .attr("stroke-opacity", 0.6)
          .selectAll("line")
          .data(links)
          .join("line")
          .attr("stroke-width", d => Math.sqrt(d.value));

      const node = svg.append("g")
          .attr("stroke", "#fff")
          .attr("stroke-width", 1.5)
          .selectAll("circle")
          .data(nodes)
          .join("circle")
          .attr("r", 5)
          .attr("fill", "blue")
          .call(this.drag(simulation));

      node.append("title")
          .text(d => d.id);

      simulation.on("tick", () => {
        link
            .attr("x1", d => d.source.x)
            .attr("y1", d => d.source.y)
            .attr("x2", d => d.target.x)
            .attr("y2", d => d.target.y);

        node
            .attr("cx", d => d.x)
            .attr("cy", d => d.y);
      });
    },
    drag(simulation) {
      function dragstarted(event, d) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      }

      function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
      }

      function dragended(event, d) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      }

      return d3.drag()
          .on("start", dragstarted)
          .on("drag", dragged)
          .on("end", dragended);
    },
    fetchData() {
      fetch(this.datasetUrl)
          .then(response => response.json())
          .then(data => {
            this.createForceGraph(data);
          });
    }
  },
  mounted() {
    this.fetchData();
  }
};
</script>

<style>
.force-graph {
  width: 100%;
  height: 100%;
}
</style>
