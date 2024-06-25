<template>
  <div id="app">
    <b-container class="d-flex justify-content-center mt-5">
      <b-row>
        <b-col>
          <h1>Titolo del Progetto</h1>
        </b-col>
      </b-row>
    </b-container>
    <ForceGraph></ForceGraph>
  </div>
</template>

<script>
import ForceGraph from "@/components/ForceGraph1.vue";

export default {
  name: 'App',
  components: {ForceGraph},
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