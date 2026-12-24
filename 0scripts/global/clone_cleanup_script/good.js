var gr = new GlideRecord("sys_properties");
gr.addQuery("name", "glide.email.smtp.active");
gr.query();
if (gr.next()) {
    gr.setValue("value", "false");
    if (!gr.update()) gs.logError("Failed to disable outbound email", "CloneCleanup");
}
