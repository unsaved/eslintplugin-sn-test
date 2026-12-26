var gr = new GlideRecord("sys_properties");
gr.get("name", "instance_name");
gs.log(gr.getValue("value"), "CloneCleanup");
