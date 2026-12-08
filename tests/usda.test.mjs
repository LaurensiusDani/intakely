import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

function catalog(send) {
    const context = { $os: { getenv: () => "test" }, $http: { send },
        ApiError: Error, BadRequestError: Error, NotFoundError: Error };
    function load(path) {
        const module = { exports: {} };
        const source = readFileSync(new URL(path, import.meta.url), "utf8");
        runInNewContext(source, { ...context, module, __hooks: "../backend/pb_hooks", require: load });
        return module.exports;
    }
    return load("../backend/src/application/catalog/ingredients.js");
}

test("search cleans input and preserves alternatives, zero, missing macros and kcal units", () => {
    const service = catalog(req => {
        assert.equal(JSON.parse(req.body).query, "chicken breast");
        return { statusCode: 200, json: { foods: [1, 2].map(fdcId => ({
            fdcId, description: "Chicken", foodNutrients: [
                { nutrientId: 1008, unitName: "kJ", value: 440 },
                { nutrientId: 2048, unitName: "KCAL", value: 105 },
                { nutrientId: 1004, unitName: "G", value: 0 }]
        })) } };
    });
    const result = service.search(" chicken   breast ");
    assert.equal(result.items.length, 2);
    assert.deepEqual({...result.items[0].per100g}, { caloriesKcal:105, proteinG:null, fatG:0, carbsG:null });
});

test("comparison uses selected order and propagates unknown values", () => {
    const service = catalog(() => ({ statusCode: 200, json: [2,1].map(fdcId => ({
        fdcId, dataType: "Foundation", description: "Food", foodNutrients: [
            { nutrient: { id:1003, unitName:"g" }, amount:fdcId * 5 }]
    })) }));
    assert.deepEqual({...service.compare("2","1").differencePer100g},
        { caloriesKcal:null, proteinG:-5, fatG:null, carbsG:null });
    assert.throws(() => service.compare("1","1"));
});

test("compare resolves cleaned names, prioritizes exact names and honors nutrient preferences", () => {
    const service = catalog(req => {
        const {query} = JSON.parse(req.body);
        const food = (fdcId, description, protein, fat) => ({ fdcId, description, foodNutrients: [
            { nutrientId:1003, unitName:"G", value:protein }, { nutrientId:1004, unitName:"G", value:fat }
        ] });
        const foods = query === "chicken breast" ? [food(1,"Chicken breast soup",2,1),food(2,"Chicken, breast",25,5)] :
            query === "tempeh" ? [food(3,"Tempeh, cooked",19,3)] : [food(4,"Unrelated",10,4)];
        return { statusCode:200, json:{ foods } };
    });
    const compare = criteria => service.compare(" chicken   breast ", "tempeh", criteria);
    assert.equal(compare("proteinG:higher").winnerFdcId, 2);
    assert.equal(compare("proteinG:higher,fatG:lower").outcome, "tradeoff");
    assert.equal(compare("caloriesKcal:lower").outcome, "insufficient_data");
    assert.equal(compare().differencePer100g.proteinG, -6);
    assert.throws(() => service.compare("tempeh","xyz"), /second: xyz/);
    assert.throws(() => compare("proteinG:higher,proteinG:lower"));
});
