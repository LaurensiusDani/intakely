migrate((app) => {
    const targets = app.findCollectionByNameOrId("nutrition_targets");
    targets.fields.add(new SelectField({ name: "goal", maxSelect: 1, values: ["bulking", "cutting", "maintenance"] }));
    app.save(targets);
    app.db().newQuery(`UPDATE nutrition_targets SET goal = COALESCE(
        (SELECT goal FROM body_profiles WHERE body_profiles.owner = nutrition_targets.owner), ''
    )`).execute();
    const profiles = app.findCollectionByNameOrId("body_profiles");
    profiles.fields.getByName("goal").required = false;
    profiles.fields.getByName("age").min = 1;
    app.save(profiles);
}, (app) => {
    const targets = app.findCollectionByNameOrId("nutrition_targets");
    targets.fields.removeByName("goal");
    app.save(targets);
    // Existing profiles may still have ages under 18 or no goal.
});
