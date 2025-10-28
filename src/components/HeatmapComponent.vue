<template>
  <div ref="heatmapContainer" class="heatmap"></div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "CountryRevenueHeatmap",
  data() {
    return {
      datasetUrl: "public/MC3lite.json",
      width: 900,
      height: 500,
      margin: { top: 50, right: 50, bottom: 100, left: 120 },
      binsCount: 19 // plus 1 for 'Missing'
    };
  },
  methods: {
    async fetchData() {
      const response = await fetch(this.datasetUrl);
      const data = await response.json();
      const companies = data.nodes.filter(d => d.type[0] === "Company");
      this.createHeatmap(companies);
    },

    createHeatmap(companies) {
      const svg = d3.select(this.$refs.heatmapContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height);

      // Extract numeric revenues
      const valid = companies.filter(
          d => typeof d.revenue_omu[0] === "number" && !isNaN(d.revenue_omu[0])
      );
      const missing = companies.filter(
          d => d.revenue_omu[0] === "Unknown" || d.revenue_omu.length === 0
      );

      const maxRevenue = d3.max(valid, d => d.revenue_omu[0]);
      const step = maxRevenue / this.binsCount;

      // Define bins
      const bins = d3.range(this.binsCount).map(i => ({
        range: [i * step, (i + 1) * step],
        label: `${d3.format(".2s")(i * step)} - ${d3.format(".2s")(
            (i + 1) * step
        )}`,
      }));
      bins.push({ range: [NaN, NaN], label: "Missing" });

      // Countries
      const countries = Array.from(new Set(companies.map(d => d.country[0])));

      // Count companies per (country, revenue bin)
      const counts = [];
      for (const c of countries) {
        for (const b of bins) {
          let count = 0;
          if (b.label === "Missing") {
            count = missing.filter(d => d.country[0] === c).length;
          } else {
            count = valid.filter(
                d =>
                    d.country[0] === c &&
                    d.revenue_omu[0] >= b.range[0] &&
                    d.revenue_omu[0] < b.range[1]
            ).length;
          }
          counts.push({ country: c, bin: b.label, count });
        }
      }

      // Scales
      const x = d3.scaleBand()
          .domain(bins.map(b => b.label))
          .range([this.margin.left, this.width - this.margin.right])
          .padding(0.05);

      const y = d3.scaleBand()
          .domain(countries)
          .range([this.margin.top, this.height - this.margin.bottom])
          .padding(0.05);

      const color = d3.scaleSequential()
          .interpolator(d3.interpolateReds)
          .domain([0, d3.max(counts, d => d.count)]);

      // Draw cells
      svg.selectAll("rect")
          .data(counts)
          .enter()
          .append("rect")
          .attr("x", d => x(d.bin))
          .attr("y", d => y(d.country))
          .attr("width", x.bandwidth())
          .attr("height", y.bandwidth())
          .attr("fill", d => (d.count > 0 ? color(d.count) : "#f0f0f0"))
          .append("title")
          .text(d => `${d.country}\n${d.bin}\nCompanies: ${d.count}`);

      // Axes
      svg.append("g")
          .attr("transform", `translate(0,${this.height - this.margin.bottom})`)
          .call(d3.axisBottom(x))
          .selectAll("text")
          .attr("transform", "rotate(-45)")
          .style("text-anchor", "end")
          .style("font-size", "10px");

      svg.append("g")
          .attr("transform", `translate(${this.margin.left},0)`)
          .call(d3.axisLeft(y))
          .selectAll("text")
          .style("font-size", "10px");

      // Color legend
      const legendWidth = 200, legendHeight = 10;
      const legendX = d3.scaleLinear()
          .domain(color.domain())
          .range([0, legendWidth]);

      const legendAxis = d3.axisBottom(legendX)
          .ticks(5)
          .tickFormat(d3.format("d"));

      const legend = svg.append("g")
          .attr("transform", `translate(${this.width - legendWidth - 60}, ${this.margin.top - 30})`);

      const defs = svg.append("defs");
      const gradient = defs.append("linearGradient")
          .attr("id", "heatLegend")
          .attr("x1", "0%")
          .attr("x2", "100%");

      gradient.append("stop").attr("offset", "0%").attr("stop-color", color.range()[0]);
      gradient.append("stop").attr("offset", "100%").attr("stop-color", color.range()[1]);

      legend.append("rect")
          .attr("width", legendWidth)
          .attr("height", legendHeight)
          .style("fill", "url(#heatLegend)");

      legend.append("g")
          .attr("transform", `translate(0,${legendHeight})`)
          .call(legendAxis);
    }
  },

  mounted() {
    this.fetchData();
  }
};
</script>

<style>
.heatmap {
  width: 100%;
  height: 100%;
  overflow-x: auto;
}

rect:hover {
  stroke: black;
  stroke-width: 1.5px;
}
</style>
