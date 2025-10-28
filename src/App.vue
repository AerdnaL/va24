<template>
  <div id="app">
    <b-container class="d-flex justify-content-center mt-5">
      <b-row>
        <b-col>
          <h1>Titolo del Progetto</h1>
        </b-col>
      </b-row>
    </b-container>
    <CompanyRevenueBubbles></CompanyRevenueBubbles>
    <b-container class="d-flex justify-content-center mt-5">
      <b-row>
        <b-col>
          <h1>Sezione Comparativa</h1>
        </b-col>
      </b-row>
    </b-container>
    <HeatmapComponent></HeatmapComponent>
  </div>
</template>

<script>
import CompanyRevenueBubbles from "@/components/CompanyRevenueBubbles.vue";
import HeatmapComponent from "@/components/HeatmapComponent.vue";

export default {
  name: 'App',
  components: {CompanyRevenueBubbles, HeatmapComponent},
  data(){
    return {
      data: null,
    };
  },
/*  mounted() {
    fetch('/MC3.json')
        .then(response => response.json())
        .then(data => {
          this.data = data;
        })
        .catch(error => {
          console.error('Error fetching JSON:', error);
        });
  },*/
}
</script>

<style>
@import 'bootstrap/dist/css/bootstrap.css';
@import 'bootstrap-vue-next/dist/bootstrap-vue-next.css';
</style>
