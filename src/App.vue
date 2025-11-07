<template>
  <div id="app">
    <b-container class="d-flex justify-content-center mt-5">
      <b-row>
        <b-col>
          <h1>Visual Analytics 2024 - VAST 2023 MC1</h1>
        </b-col>
      </b-row>
    </b-container>

    <div class="my-5">
      <ChordDiagram
          @entity-changed="updatePrimaryEntity"
          @link-filter-changed="updateRelationshipFilter" />
    </div>

    <div class="mt-5">
      <ForceNetwork
          :primary-entity-id="primaryEntity"
          :link-filter-key="activeRelationshipFilter" />
    </div>
  </div>
</template>

<script>
import ChordDiagram from "@/components/ChordDiagram.vue";
import ForceNetwork from "@/components/ForceNetwork.vue";

export default {
  name: 'App',
  components: {ChordDiagram, ForceNetwork},
  data() {
    return {
      primaryEntity: "Mar de la Vida OJSC",
      activeRelationshipFilter: null,
    };
  },
  methods: {
    updatePrimaryEntity(newEntityId) {
      console.log(`App.vue: Primary entity changed to: ${newEntityId}`);
      this.primaryEntity = newEntityId;
    },
    updateRelationshipFilter(newKey) {
      this.activeRelationshipFilter = newKey;
    }
  }
}
</script>

<style>
@import 'bootstrap/dist/css/bootstrap.css';
@import 'bootstrap-vue-next/dist/bootstrap-vue-next.css';
</style>
