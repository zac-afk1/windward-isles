/* Windward · port trade profiles: what each town makes and what it needs */
(function () {
  'use strict';
  const W = (window.W = window.W || {});

  const PROFILES = {
    port_royal: {
      produces: ['rum', 'sugar', 'molasses', 'coffee'],
      demands: ['food', 'cloth', 'weapons', 'tobacco', 'cocoa', 'spices', 'wine', 'mahogany', 'silver', 'indigo'],
      line: 'Known for rum, sugar, molasses and coffee. Always buys food, cloth, weapons, tobacco, cocoa, spices, wine, mahogany, silver and indigo.'
    },
    havana: {
      produces: ['sugar', 'tobacco', 'mahogany'],
      demands: ['rum', 'coffee', 'cloth', 'food', 'wine', 'indigo', 'molasses', 'spices', 'weapons'],
      line: 'Known for sugar, tobacco and mahogany. Always buys rum, coffee, cloth, food, wine, indigo, molasses, spices and weapons.'
    },
    nassau: {
      produces: ['timber', 'food', 'weapons'],
      demands: ['rum', 'cloth', 'sugar', 'wine', 'mahogany', 'coffee', 'cocoa', 'spices', 'indigo', 'silver', 'molasses', 'tobacco'],
      line: 'Known for timber, food and weapons. Always buys rum, cloth, sugar, wine, mahogany, coffee, cocoa, spices, indigo, silver, molasses and tobacco.'
    },
    santo_domingo: {
      produces: ['cocoa', 'coffee', 'timber', 'mahogany'],
      demands: ['food', 'spices', 'tobacco', 'wine', 'indigo', 'molasses', 'rum', 'sugar', 'cloth', 'weapons', 'silver'],
      line: 'Known for cocoa, coffee, timber and mahogany. Always buys food, spices, tobacco, wine, indigo, molasses, rum, sugar, cloth, weapons and silver.'
    },
    port_au_prince: {
      produces: ['sugar', 'rum', 'coffee', 'indigo'],
      demands: ['cloth', 'weapons', 'timber', 'wine', 'mahogany', 'food', 'cocoa', 'spices', 'molasses', 'tobacco', 'silver'],
      line: 'Known for sugar, rum, coffee and indigo. Always buys cloth, weapons, timber, wine, mahogany, food, cocoa, spices, molasses, tobacco and silver.'
    },
    willemstad: {
      produces: ['cloth', 'spices', 'wine'],
      demands: ['sugar', 'cocoa', 'tobacco', 'weapons', 'indigo', 'silver', 'rum', 'coffee', 'molasses', 'food', 'timber', 'mahogany'],
      line: 'Known for cloth, spices and wine. Always buys sugar, cocoa, tobacco, weapons, indigo, silver, rum, coffee, molasses, food, timber and mahogany.'
    },
    cartagena: {
      produces: ['cocoa', 'tobacco', 'weapons', 'silver'],
      demands: ['sugar', 'timber', 'rum', 'wine', 'molasses', 'food', 'cloth', 'coffee', 'spices', 'indigo', 'mahogany'],
      line: 'Known for cocoa, tobacco, weapons and silver. Always buys sugar, timber, rum, wine, molasses, food, cloth, coffee, spices, indigo and mahogany.'
    },
    bridgetown: {
      produces: ['sugar', 'rum', 'molasses'],
      demands: ['cloth', 'tobacco', 'spices', 'weapons', 'wine', 'mahogany', 'silver', 'food', 'coffee', 'cocoa', 'indigo', 'timber'],
      line: 'Known for sugar, rum and molasses. Always buys cloth, tobacco, spices, weapons, wine, mahogany, silver, food, coffee, cocoa, indigo and timber.'
    },
    st_thomas: {
      produces: ['sugar', 'rum', 'molasses'],
      demands: ['cloth', 'weapons', 'food', 'wine', 'mahogany', 'spices', 'coffee', 'cocoa'],
      line: 'Danish free port of the West Indies. Sugar and rum leave its harbour.'
    },
    cap_francais: {
      produces: ['sugar', 'coffee', 'indigo'],
      demands: ['cloth', 'weapons', 'timber', 'wine', 'mahogany', 'food', 'spices'],
      line: 'French haven on the north coast of Hispaniola. Coffee and indigo are its pride.'
    }
  };

  function apply() {
    if (!W.PORTS) return;
    W.PORTS.forEach(function (p) {
      const pr = PROFILES[p.id];
      if (!pr) return;
      p.produces = pr.produces.slice();
      p.demands = pr.demands.slice();
      p.profile = pr.line;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else setTimeout(apply, 0);
})();
