var gr = new GlideRecord("incident");
gr.query();
while (gr.next()) {
    const num = gr.getValue("number");
    gs.print(num);
}
