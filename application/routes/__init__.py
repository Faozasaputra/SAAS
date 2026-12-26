from . import academic, activity, assignments, automation, communication, identity, pages, people, reporting, system

BLUEPRINTS = (pages.bp, identity.bp, people.bp, academic.bp, activity.bp, assignments.bp, communication.bp, reporting.bp, automation.bp, system.bp)


def register(app):
    for blueprint in BLUEPRINTS:
        app.register_blueprint(blueprint)
