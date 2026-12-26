from application.services import alerts, assignments


def _describe(tally):
    return (f"{tally['created']} alert baru, {tally['escalated']} naik prioritas, "
            f"{tally['repeated']} masih berlangsung, {tally['resolved']} pulih")


def attendance_check():
    return _describe(alerts.check_attendance())


def alert_check():
    return _describe(alerts.check_all())


def assignment_reminder():
    return f"{assignments.remind()} pengingat dikirim"
