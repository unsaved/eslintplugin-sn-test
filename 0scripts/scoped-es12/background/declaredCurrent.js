const current = new GlideRecord("incident");
if (current.get("number", "INC0010001")) gs.info(current.getValue("short_description"));
