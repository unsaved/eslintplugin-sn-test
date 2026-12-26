var current = new GlideRecord("sys_properties");
if (current.get("name", "instance_name")) gs.log(current.getValue("value"), "CloneCleanup");
