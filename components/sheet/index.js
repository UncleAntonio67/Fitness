Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: "" },
    subtitle: { type: String, value: "" },
    showClose: { type: Boolean, value: true },
    safeBottom: { type: Boolean, value: true }
  },
  methods: {
    onMaskTap() {
      this.triggerEvent("close");
    },
    onClose() {
      this.triggerEvent("close");
    },
    stop() {}
  }
});

