Component({
  properties: {
    exercise: { type: Object, value: null },
    showAdd: { type: Boolean, value: false },
    addLabel: { type: String, value: "确认加入" }
  },
  methods: {
    onAdd() {
      this.triggerEvent("add", { exercise: this.properties.exercise });
    }
  }
});

