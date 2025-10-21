<template>
  <div class="bubble-container">
    <!-- Dropdown menu -->
    <div class="controls">
      <label for="bubbleCount">Number of bubbles: </label>
      <select id="bubbleCount" v-model="selectedBubbleCount" @change="updateBubbleCount">
        <option value="10">10</option>
        <option value="20">20</option>
        <option value="50">50</option>
      </select>
    </div>

    <!-- Chart -->
    <div ref="chartContainer" class="bubble-chart"></div>
  </div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "CompanyRevenueBubbles",
  data() {
    return {
      datasetUrl: "public/MC3.json",
      width: 800,
      height: 600,
      maxBubbles: 50, // default number
      selectedBubbleCount: 50, // bound to dropdown
      dataCache: null, // store loaded data to re-render without refetching
    };
  },
  methods: {
    async createBubbleChart(data) {
      // 1️⃣ Filter valid companies with numeric revenue
      let companies = data.nodes
          .filter(d => d.type[0] === "Company" && !isNaN(+d.revenue_omu[0]))
          .map(d => ({
            id: d.id[0],
            revenue: +d.revenue_omu[0],
            country: d.country[0],
          }));

      // 2️⃣ Sort and keep top N
      companies = companies
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, this.maxBubbles);

      // 3️⃣ Define scales
      const radiusScale = d3.scaleSqrt()
          .domain([0, d3.max(companies, d => d.revenue)])
          .range([5, 80]);

      const color = d3.scaleOrdinal(d3.schemeTableau10);
      const formatRevenue = d3.format(",.2f");

      // 4️⃣ Clear previous render
      d3.select(this.$refs.chartContainer).selectAll("*").remove();

      // 5️⃣ Create SVG
      const svg = d3.select(this.$refs.chartContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height);

      // 6️⃣ Tooltip
      const tooltip = d3.select(this.$refs.chartContainer)
          .append("div")
          .attr("class", "tooltip")
          .style("opacity", 0);

      // 7️⃣ Force simulation
      const simulation = d3.forceSimulation(companies)
          .force("charge", d3.forceManyBody().strength(5))
          .force("center", d3.forceCenter(this.width / 2, this.height / 2))
          .force("collision", d3.forceCollide().radius(d => radiusScale(d.revenue) + 2));

      // 8️⃣ Draw bubbles
      const node = svg.selectAll("circle")
          .data(companies)
          .join("circle")
          .attr("r", d => radiusScale(d.revenue))
          .attr("fill", d => color(d.country))
          .attr("stroke", "#fff")
          .attr("stroke-width", 1.5)
          .on("mouseover", function (event, d) {
            tooltip.transition().duration(200).style("opacity", 1);
            tooltip.html(`
            <strong>${d.id}</strong><br/>
            Country: ${d.country}<br/>
            Revenue: ${formatRevenue(d.revenue)} OMU
          `)
                .style("left", event.pageX + 10 + "px")
                .style("top", event.pageY - 28 + "px");
            d3.select(this).attr("stroke", "#000").attr("stroke-width", 2);
          })
          .on("mousemove", function (event) {
            const containerRect = event.currentTarget.closest(".bubble-chart").getBoundingClientRect();
            const tooltipWidth = tooltip.node().offsetWidth;
            const tooltipHeight = tooltip.node().offsetHeight;

            let left = event.clientX - containerRect.left + 10;
            let top = event.clientY - containerRect.top - 28;

            // prevent tooltip from going out of bounds
            if (left + tooltipWidth > containerRect.width) left -= tooltipWidth + 20;
            if (top + tooltipHeight > containerRect.height) top -= tooltipHeight + 20;

            tooltip
                .style("left", left + "px")
                .style("top", top + "px");
          })
          .on("mouseout", function () {
            tooltip.transition().duration(300).style("opacity", 0);
            d3.select(this).attr("stroke", "#fff").attr("stroke-width", 1.5);
          })
          .call(this.drag(simulation));

      // 9️⃣ Labels
      const label = svg.selectAll("text")
          .data(companies)
          .join("text")
          .text(d => d.id)
          .attr("font-size", "10px")
          .attr("text-anchor", "middle")
          .style("pointer-events", "none");

      // 🔟 Keep inside bounds
      simulation.on("tick", () => {
        node
            .attr("cx", d => (d.x = Math.max(radiusScale(d.revenue), Math.min(this.width - radiusScale(d.revenue), d.x))))
            .attr("cy", d => (d.y = Math.max(radiusScale(d.revenue), Math.min(this.height - radiusScale(d.revenue), d.y))));

        label
            .attr("x", d => d.x)
            .attr("y", d => d.y + 3);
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

    async fetchData() {
      const response = await fetch(this.datasetUrl);
      const data = await response.json();
      this.dataCache = data; // cache the data
      this.createBubbleChart(data);
    },

    // Called when dropdown changes
    updateBubbleCount() {
      this.maxBubbles = Number(this.selectedBubbleCount);
      if (this.dataCache) {
        this.createBubbleChart(this.dataCache);
      } else {
        this.fetchData();
      }
    },
  },

  mounted() {
    this.fetchData();
  },
};
</script>

<style>
.bubble-container {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.controls {
  margin-bottom: 10px;
}

.bubble-chart {
  width: 800px;
  height: 600px;
  position: relative;
  background: #fafafa;
  font-family: sans-serif;
}

.tooltip {
  position: absolute;
  background-color: rgba(0, 0, 0, 0.8);
  color: white;
  padding: 8px 10px;
  border-radius: 4px;
  font-size: 12px;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
</style>
