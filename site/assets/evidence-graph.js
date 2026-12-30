/* APEXVOIDX Evidence Graph + Provenance DAG (avx-eg-v1).
   Production core data structure for claim -> source -> passage -> claim
   provenance. This module is deterministic, offline and provider-independent.
   Source roles, search activity and origin relations remain assertions unless
   authenticated by a separate evidence verifier. Graph hashes are
   tamper-evident checksums, not signatures or proof of truth. */
(function (root) {
  "use strict";

  var VERSION = "avx-eg-v1";
  var SCHEMA = "apexvoidx-evidence-graph";
  var EDGE_TYPES = [
    "records-claim", "records-source-reference", "provides-passage",
    "supports", "contradicts", "contextualizes", "unknown-stance",
    "operator-reported-search-result", "derived-from", "syndicated-from",
    "shares-origin-with"
  ];

  function object(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function string(value, max) {
    return typeof value === "string" ? value.slice(0, max || 4000) : "";
  }
  function stable(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value))
      return "[" + value.map(stable).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + stable(value[key]);
    }).join(",") + "}";
  }
  function cryptoApi() {
    var hode = root.ApexHODE;
    if (!hode || typeof hode.sha256Hex !== "function")
      throw new Error("Native HODE SHA-256 is required to create or verify evidence graphs.");
    return hode;
  }
  function sha(value) {
    return cryptoApi().sha256Hex(typeof value === "string" ? value : stable(value));
  }
  function encode(value) {
    return encodeURIComponent(String(value));
  }
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  function edge(from, to, relation, assertion) {
    return {
      from: from,
      to: to,
      relation: relation,
      assertion: assertion || "record-derived"
    };
  }
  function normalizeSources(record) {
    var all = Array.isArray(record.sources) ? record.sources.slice() : [];
    if (object(record.primarySource) &&
        !all.some(function (s) { return s && s.id === record.primarySource.id; })) {
      all.push({
        id: record.primarySource.id,
        name: record.primarySource.name,
        url: record.primarySource.url,
        originId: record.primarySource.originId || record.primarySource.id,
        role: "unknown",
        assertedRole: "unknown",
        roleAssertion: "legacy-record-unverified",
        stance: "unknown"
      });
    }
    return all.filter(object);
  }
  function topologicalOrder(nodes, edges) {
    var ids = nodes.map(function (node) { return node.id; });
    var indegree = Object.create(null), outgoing = Object.create(null);
    ids.forEach(function (id) { indegree[id] = 0; outgoing[id] = []; });
    edges.forEach(function (item) {
      if (!Object.prototype.hasOwnProperty.call(indegree, item.from) ||
          !Object.prototype.hasOwnProperty.call(indegree, item.to))
        throw new Error("Evidence graph contains a dangling edge: " + item.from + " -> " + item.to);
      if (item.from === item.to)
        throw new Error("Evidence graph contains a self-cycle at " + item.from);
      outgoing[item.from].push(item.to);
      indegree[item.to]++;
    });
    Object.keys(outgoing).forEach(function (id) { outgoing[id].sort(compare); });
    var ready = ids.filter(function (id) { return indegree[id] === 0; }).sort(compare);
    var result = [];
    while (ready.length) {
      var current = ready.shift();
      result.push(current);
      outgoing[current].forEach(function (next) {
        indegree[next]--;
        if (indegree[next] === 0) {
          ready.push(next);
          ready.sort(compare);
        }
      });
    }
    if (result.length !== ids.length)
      throw new Error("Evidence provenance is cyclic; a DAG cannot be constructed.");
    return result;
  }
  function appendNode(nodes, byId, node) {
    if (byId[node.id]) throw new Error("Duplicate evidence graph node: " + node.id);
    byId[node.id] = true;
    nodes.push(node);
  }
  function build(record, capturedAt) {
    var ef = root.ApexEvidenceFoundation;
    if (!ef || typeof ef.validateClaimRecord !== "function")
      throw new Error("Native Evidence Foundation is unavailable.");
    var checked = ef.validateClaimRecord(record);
    if (!checked || checked.ok !== true)
      throw new Error("Claim record failed EF-v1 validation: " +
        ((checked && checked.errors) || []).join("; "));
    if (typeof capturedAt !== "string" || !Number.isFinite(Date.parse(capturedAt)))
      throw new Error("Evidence graph capturedAt must be a valid timestamp.");

    var claimText = string(record.exactText || record.originalClaim, 4000);
    if (!claimText) throw new Error("Evidence graph requires an exact claim.");
    var claimId = "claim:" + sha(claimText);
    var captureId = "capture:" + sha(claimId + "|" + capturedAt);
    var nodes = [], edges = [], byId = Object.create(null), sourceIds = Object.create(null);
    var sources = normalizeSources(record);
    var sourceNodes = Object.create(null);
    var evidence = Array.isArray(record.evidence) ? record.evidence : [];

    appendNode(nodes, byId, {
      id: claimId, kind: "claim", layer: "claims",
      exactText: claimText, claimSha256: sha(claimText),
      computedStance: record.stance || "uncertain",
      evidenceState: record.evidenceState || "not-investigated"
    });
    appendNode(nodes, byId, {
      id: captureId, kind: "capture", layer: "provenance",
      capturedAt: capturedAt,
      method: "owner-entered-source-passage",
      sourceInspection: record.captureAttestations
        ? record.captureAttestations.sourceInspection : "legacy-unattested",
      sourceAuthentication: "not-established",
      remoteFetch: false
    });
    edges.push(edge(captureId, claimId, "records-claim", "owner-capture"));

    sources.forEach(function (source) {
      var sourceId = string(source.id, 200);
      if (!sourceId) throw new Error("Every source node requires a stable source ID.");
      if (sourceIds[sourceId]) throw new Error("Duplicate source ID cannot be represented in the DAG: " + sourceId);
      sourceIds[sourceId] = true;
      var id = "source:" + encode(sourceId);
      sourceNodes[sourceId] = id;
      appendNode(nodes, byId, {
        id: id, kind: "source", layer: "sources", sourceId: sourceId,
        name: string(source.name, 200),
        url: string(source.url, 1000),
        canonicalUrl: ef.canonicalizeUrl(source.url || ""),
        originId: string(source.originId || source.id, 200),
        role: string(source.role || "unknown", 40),
        assertedRole: string(source.assertedRole || "unknown", 40),
        roleAuthentication: source.roleAssertion || "legacy-unattested",
        sourceAuthentication: "not-established",
        independence: "not-established"
      });
      edges.push(edge(captureId, id, "records-source-reference", "operator-entered"));
    });

    /* Directed provenance points from original source to derived copy.
       A missing ancestor becomes an explicit unresolved node, never an
       invented source. Shared origins are represented as terminal group
       nodes, avoiding false directed edges between peer sources. */
    sources.forEach(function (source) {
      var childId = sourceNodes[String(source.id)];
      ["derivedFrom", "syndicatedFrom"].forEach(function (field) {
        var parentValue = string(source[field], 200);
        if (!parentValue) return;
        var parentId = sourceNodes[parentValue];
        if (!parentId) {
          parentId = "source-missing:" + encode(parentValue);
          if (!byId[parentId]) appendNode(nodes, byId, {
            id: parentId, kind: "source-ancestor", layer: "sources",
            sourceId: parentValue, resolution: "unresolved-parent",
            sourceAuthentication: "not-established"
          });
        }
        edges.push(edge(parentId, childId,
          field === "derivedFrom" ? "derived-from" : "syndicated-from",
          "recorded-provenance-assertion"));
      });
    });

    var sharedPairs = Object.create(null);
    sources.forEach(function (source) {
      var sharedId = string(source.sharedOriginWith, 200);
      if (!sharedId || sharedId === String(source.id)) return;
      var pair = [String(source.id), sharedId].sort(compare);
      var pairKey = pair.join("|");
      if (sharedPairs[pairKey]) return;
      sharedPairs[pairKey] = true;
      var sharedGroup = "origin:shared:" + encode(pair[0]) + ":" + encode(pair[1]);
      appendNode(nodes, byId, {
        id: sharedGroup, kind: "origin-group", layer: "provenance",
        originId: null, memberSourceIds: pair,
        authentication: "not-established"
      });
      pair.forEach(function (sourceId) {
        var memberId = sourceNodes[sourceId];
        if (!memberId) {
          memberId = "source-missing:" + encode(sourceId);
          if (!byId[memberId]) appendNode(nodes, byId, {
            id: memberId, kind: "source-ancestor", layer: "sources",
            sourceId: sourceId, resolution: "unresolved-shared-origin",
            sourceAuthentication: "not-established"
          });
        }
        edges.push(edge(memberId, sharedGroup, "shares-origin-with",
          "recorded-shared-origin-assertion"));
      });
    });
    var groups = Object.create(null);
    sources.forEach(function (source) {
      var originId = string(source.originId || source.id, 200);
      if (!originId) return;
      if (!groups[originId]) groups[originId] = [];
      groups[originId].push(String(source.id));
    });
    Object.keys(groups).sort(compare).forEach(function (originId) {
      if (groups[originId].length < 2) return;
      var groupId = "origin:" + encode(originId);
      appendNode(nodes, byId, {
        id: groupId, kind: "origin-group", layer: "provenance",
        originId: originId, memberSourceIds: groups[originId].slice().sort(compare),
        authentication: "not-established"
      });
      groups[originId].forEach(function (sourceId) {
        edges.push(edge(sourceNodes[sourceId], groupId, "shares-origin-with",
          "recorded-origin-assertion"));
      });
    });

    var investigation = object(record.investigation) ? record.investigation : {};
    function addInvestigation(id, activity, query, at, performed) {
      if (!query && !performed) return;
      var nodeId = "investigation:" + id;
      appendNode(nodes, byId, {
        id: nodeId, kind: "investigation", layer: "provenance",
        activity: activity, query: string(query, 500) || null,
        performed: performed === true,
        timestamp: string(at, 40) || null,
        attribution: "owner-reported",
        remotelyVerified: false
      });
      sources.forEach(function (source) {
        edges.push(edge(nodeId, sourceNodes[String(source.id)],
          "operator-reported-search-result", "owner-reported"));
      });
    }
    addInvestigation("source-search", "source-search",
      investigation.query, investigation.searchedAt, investigation.searched === true);
    addInvestigation("counter-search", "contradiction-search",
      investigation.counterQuery, investigation.counterSearchedAt,
      investigation.counterSearched === true);

    evidence.forEach(function (item, index) {
      var sourceId = string(item.sourceId, 200);
      var sourceNodeId = sourceNodes[sourceId];
      if (!sourceNodeId)
        throw new Error("Passage " + index + " references a missing source: " + sourceId);
      var evidenceId = "evidence:" + String(index).padStart(4, "0");
      var stance = ["supporting", "contradicting", "neutral", "unknown"].indexOf(item.stance) >= 0
        ? item.stance : "unknown";
      appendNode(nodes, byId, {
        id: evidenceId, kind: "passage", layer: "evidence",
        index: index, sourceId: sourceId,
        exactPassage: string(item.passage, 2000),
        passageSha256: sha(string(item.passage, 2000)),
        url: string(item.url, 1000),
        stance: stance,
        quality: string(item.quality || "unknown", 40),
        assertedSourceRole: string(item.assertedSourceRole || "unknown", 40),
        provenanceStatus: "operator-entered-not-authenticated"
      });
      edges.push(edge(sourceNodeId, evidenceId, "provides-passage", "record-derived"));
      var relation = stance === "supporting" ? "supports"
        : stance === "contradicting" ? "contradicts"
        : stance === "neutral" ? "contextualizes" : "unknown-stance";
      edges.push(edge(evidenceId, claimId, relation, "passage-stance-assertion"));
    });

    nodes.sort(function (a, b) { return compare(a.id, b.id); });
    edges.sort(function (a, b) {
      return compare(a.from, b.from) || compare(a.to, b.to) ||
        compare(a.relation, b.relation);
    });
    var order = topologicalOrder(nodes, edges);
    var roots = nodes.filter(function (node) {
      return !edges.some(function (item) { return item.to === node.id; });
    }).map(function (node) { return node.id; }).sort(compare);
    var counts = { claims: 0, sources: 0, passages: 0, investigations: 0,
      captures: 0, ancestors: 0, originGroups: 0 };
    nodes.forEach(function (node) {
      if (node.kind === "claim") counts.claims++;
      else if (node.kind === "source") counts.sources++;
      else if (node.kind === "passage") counts.passages++;
      else if (node.kind === "investigation") counts.investigations++;
      else if (node.kind === "capture") counts.captures++;
      else if (node.kind === "source-ancestor") counts.ancestors++;
      else if (node.kind === "origin-group") counts.originGroups++;
    });
    return {
      schema: SCHEMA, version: VERSION,
      graphId: "eg-" + sha(claimId + "|" + capturedAt),
      claimId: claimId, capturedAt: capturedAt,
      direction: "provenance-origin-to-derived-evidence-to-claim",
      maturity: "Production",
      nodes: nodes, edges: edges, roots: roots,
      topologicalOrder: order,
      counts: counts,
      evidenceState: record.evidenceState,
      integrity: { algorithm: "HODE-SHA-256", digest: null,
        note: "Tamper-evident local checksum; not a signature, source authentication, or truth proof." }
    };
  }
  function unsigned(graph) {
    var copy = clone(graph);
    if (copy.integrity) copy.integrity.digest = null;
    return copy;
  }
  function createGraph(record, options) {
    options = object(options) ? options : {};
    var capturedAt = options.capturedAt || new Date().toISOString();
    var graph = build(record, capturedAt);
    graph.integrity.digest = sha(unsigned(graph));
    return graph;
  }
  function validateGraph(graph, record) {
    var errors = [];
    if (!object(graph)) return { ok: false, errors: ["graph is not an object"] };
    if (!object(record)) return { ok: false, errors: ["claim record is not an object"] };
    try {
      var ef = root.ApexEvidenceFoundation;
      var recCheck = ef && ef.validateClaimRecord(record);
      if (!recCheck || recCheck.ok !== true)
        errors.push("underlying EF claim record is invalid");
      if (graph.schema !== SCHEMA || graph.version !== VERSION)
        errors.push("graph schema/version mismatch");
      if (!graph.integrity || graph.integrity.algorithm !== "HODE-SHA-256")
        errors.push("integrity algorithm missing or unsupported");
      if (graph.integrity && graph.integrity.digest !== sha(unsigned(graph)))
        errors.push("graph digest mismatch");
      if (Array.isArray(graph.nodes) && Array.isArray(graph.edges)) {
        graph.edges.forEach(function (item) {
          if (!item || EDGE_TYPES.indexOf(item.relation) < 0)
            errors.push("unsupported provenance edge relation");
        });
        topologicalOrder(graph.nodes, graph.edges);
      } else errors.push("nodes/edges arrays missing");
      if (!errors.length) {
        var expected = createGraph(record, { capturedAt: graph.capturedAt });
        if (stable(expected) !== stable(graph))
          errors.push("graph does not match its canonical claim/evidence source record");
      }
    } catch (error) {
      errors.push(string(error && error.message || error, 500));
    }
    return { ok: errors.length === 0, errors: errors };
  }
  function getNode(graph, id) {
    if (!object(graph) || !Array.isArray(graph.nodes)) return null;
    return graph.nodes.find(function (node) { return node.id === id; }) || null;
  }
  function pathsToClaim(graph, nodeId) {
    var claim = graph && graph.claimId;
    if (!claim || !getNode(graph, nodeId)) return [];
    var outgoing = Object.create(null);
    graph.edges.forEach(function (item) {
      if (!outgoing[item.from]) outgoing[item.from] = [];
      outgoing[item.from].push(item.to);
    });
    var found = [], queue = [[nodeId]], maxPaths = 32, visits = 0;
    while (queue.length && found.length < maxPaths && visits++ < 5000) {
      var path = queue.shift(), current = path[path.length - 1];
      if (current === claim) { found.push(path); continue; }
      (outgoing[current] || []).slice().sort(compare).forEach(function (next) {
        if (path.indexOf(next) < 0) queue.push(path.concat([next]));
      });
    }
    return found;
  }

  var api = {
    VERSION: VERSION, SCHEMA: SCHEMA, EDGE_TYPES: EDGE_TYPES.slice(),
    stableStringify: stable, topologicalOrder: topologicalOrder,
    createGraph: createGraph, validateGraph: validateGraph,
    getNode: getNode, pathsToClaim: pathsToClaim
  };
  root.ApexVoidXEvidenceGraph = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
