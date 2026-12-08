"""Project the pinned Backend #332 fixture results into browser test data."""

import json
import sys
from dataclasses import asdict, replace
from datetime import datetime

BACKEND_REVISION = "e01778a103747bcaffecb071f732da994fb0a990"


def export(fixture):
    build = fixture.explain(
        fixture.SCOPE, fixture.BUILD, fixture.AS_OF, fixture.FACTS, fixture.ALTERNATIVE,
    )
    bench_swap = replace(fixture.REQUESTED, bench=fixture.BENCH_B.name)
    swap = fixture.explain(
        fixture.SCOPE, replace(fixture.BUILD, requested=bench_swap), fixture.AS_OF, fixture.FACTS,
    )
    missing_qualification = tuple(fact for fact in fixture.FACTS if fact != fixture.QUALIFICATION)
    unknown = fixture.explain(
        fixture.SCOPE, replace(fixture.BUILD, requested=fixture.ALTERNATIVE),
        fixture.AS_OF, missing_qualification,
    )
    incomplete_build = fixture.explain(
        fixture.SCOPE, fixture.BUILD, fixture.AS_OF, missing_qualification, fixture.ALTERNATIVE,
    )
    if incomplete_build.suggested is not None:
        raise ValueError("The missing-qualification case must withhold the candidate")
    skill = "consulting"
    service_demand = fixture.Demand(
        fixture.SCOPE, fixture.Revision("service-visit", 1), "project-Y", skill,
        fixture.Slot(fixture.Interval(fixture.at(10), fixture.at(12)), fixture.TECH.name),
    )
    service_facts = (
        fixture.CALENDAR_TECH,
        replace(
            fixture.LOAD_TECH,
            value=fixture.CommittedLoad((replace(fixture.COMMITTED, job="project-X"),)),
        ),
        fixture.snapshot(fixture.TECH, fixture.Qualification(skill, fixture.SHIFT)),
    )
    service = fixture.explain(
        fixture.SCOPE, service_demand, fixture.AS_OF, service_facts,
        fixture.Slot(fixture.Interval(fixture.at(12), fixture.at(14)), fixture.TECH.name),
    )
    return {
        "fixture_version": 1,
        "backend_revision": BACKEND_REVISION,
        "scope": asdict(build.demand.scope),
        "as_of": build.as_of,
        "build": {
            **demand(build),
            "requested": assessment(build.requested),
            "bench_swap": assessment(swap.requested),
            "suggested": assessment(build.suggested),
        },
        "unknown": assessment(unknown.requested),
        "service": {
            **demand(service),
            "requested": assessment(service.requested),
            "suggested": assessment(service.suggested),
        },
    }


def demand(answer):
    return {
        "job": answer.demand.job,
        "source": asdict(answer.demand.source),
        "skill": answer.demand.skill,
    }


def assessment(result):
    return {
        **asdict(result.slot),
        "state": result.state,
        "findings": [asdict(row) for row in result.findings],
    }


def utc(value):
    if not isinstance(value, datetime):
        raise TypeError("Expected a fixture timestamp")
    return value.isoformat().replace("+00:00", "Z")


if __name__ == "__main__":
    sys.path.insert(0, sys.argv[1])
    import test_explanation

    print(json.dumps(export(test_explanation), default=utc, indent=2))
