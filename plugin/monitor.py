"""One read-only macOS sample for a detached, plugin-owned process group."""
import ctypes as C
import json
import os
import re
import subprocess
import sys



def devices():
    # Aggregate driver traffic across macOS, never ascribe it to a process.
    try:
        text = subprocess.check_output(
            ['/usr/sbin/ioreg', '-rc', 'IOBlockStorageDriver', '-d', '1'],
            text=True, timeout=0.8, env={'LC_ALL':'C','PATH':'/usr/bin:/bin'})
        disks = {}
        for block in text.split('<class IOBlockStorageDriver, id ')[1:]:
            name = re.match(r'0x[0-9a-f]+,', block, re.I)
            read = re.search(r'"Statistics"[^\n]*?"Bytes \(Read\)"\s*=\s*(\d+)', block)
            if not name or not read:
                return None
            disks[name.group(0)[:-1]] = int(read[1])
        return disks or None
    except (OSError,ValueError,subprocess.SubprocessError):
        return None

def sample(leader, detail, disk=True):
    if sys.platform != 'darwin' or leader <= 1 or os.getpgid(leader) != leader:
        return {}
    lib = C.CDLL(None)
    pids = (C.c_int * 256)()
    count = lib.proc_listpids(2, leader, C.byref(pids), C.sizeof(pids)) // C.sizeof(C.c_int)
    if count <= 0 or count >= len(pids):
        return {}
    # rusage_info_v2 from sys/resource.h, including the 16-byte UUID.
    base = (C.c_uint32 * 2)()
    if lib.mach_timebase_info(C.byref(base)) or not base[1]:
        return {}
    rows = []
    for pid in pids[:count]:
        usage = (C.c_uint64 * 20)()
        if pid <= 1 or lib.proc_pid_rusage(pid, 2, C.byref(usage)):
            continue
        if os.getpgid(pid) != leader:
            return {}
        rows.append(dict(pid=pid, birth=str(usage[10]), rss=usage[8], footprint=usage[9],
                         reads=usage[18], cpu=(usage[2]+usage[3])*base[0]/base[1]/1e9))
    if not any(r['pid'] == leader for r in rows):
        return {}
    lib.mach_absolute_time.restype = C.c_uint64
    result = dict(at=lib.mach_absolute_time()*base[0]/base[1]/1e9, rows=rows)
    level = C.c_int()
    length = C.c_size_t(C.sizeof(level))
    if not lib.sysctlbyname(b'kern.memorystatus_vm_pressure_level', C.byref(level), C.byref(length), None, 0):
        result['pressure'] = level.value
    # xsw_usage on Darwin. Read the system-wide used counter only.
    swap = (C.c_uint64 * 4)()
    length = C.c_size_t(C.sizeof(swap))
    if not lib.sysctlbyname(b'vm.swapusage', C.byref(swap), C.byref(length), None, 0) and length.value >= 24:
        result['swap'] = swap[2]
    if detail:
        # CMPRS is a separate macOS counter. It cannot be inferred by subtracting RSS.
        main = max(rows, key=lambda row: row['footprint'])
        try:
            output = subprocess.check_output(
                ['/usr/bin/top','-l','1','-pid',str(main['pid']),'-stats','pid,cmprs'],
                text=True, timeout=1, env={'LC_ALL':'C','PATH':'/usr/bin:/bin'})
            match = re.search(r'^\s*'+str(main['pid'])+r'\s+([0-9.]+)([BKMGTP]?)',output,re.M)
            if match:
                result['compressed'] = float(match[1])*1024**('BKMGTP'.index(match[2] or 'B'))
        except (OSError,ValueError,subprocess.SubprocessError):
            pass
    if disk:
        result["devices"] = devices()
    return result


if __name__ == '__main__':
    try:
        print(json.dumps(sample(int(sys.argv[1]), sys.argv[2]=='1', sys.argv[2]!='light')))
    except (OSError,ValueError,AttributeError,IndexError):
        print('{}')
