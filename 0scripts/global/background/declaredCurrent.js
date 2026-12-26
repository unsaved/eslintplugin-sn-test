var current = new GlideRecord("incident");
if (current.get("number", "INC0010001")) gs.log(current.getValue("short_description"), "BG");
