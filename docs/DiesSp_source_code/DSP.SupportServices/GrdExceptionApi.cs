using System;
using System.Linq;
using Guardant;

namespace DSP.SupportServices
{
  public static class GrdExceptionApi
  {
    public static void Invoke(Func<GrdE> func)
    {
      var err = func.Invoke();
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void Invoke(Func<GrdE>[] funcs)
    {
      var err = funcs.Select(func => func.Invoke()).FirstOrDefault(e => e != GrdE.OK);
      if (default(GrdE) != err)
        throw new GrdException(err);
    }

    public static void SetAccessCodes(Handle grdHandle, uint publicCode)
    {
      var err = GrdApi.GrdSetAccessCodes(grdHandle, publicCode);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdStartup(GrdFMR remoteMode)
    {
      var err = GrdApi.GrdStartup(remoteMode);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdCleanup()
    {
      var err = GrdApi.GrdCleanup();
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static Handle GrdCreateHandle(GrdCHM mode)
    {
      return GrdApi.GrdCreateHandle(mode);
    }

    public static void GrdCloseHandle(Handle grdHandle)
    {
      var err = GrdApi.GrdCloseHandle(grdHandle);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdSetAccessCodes(Handle grdHandle, uint publicCode)
    {
      var err = GrdApi.GrdSetAccessCodes(grdHandle, publicCode);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdSetAccessCodes(Handle grdHandle, uint publicCode, uint privateRd)
    {
      var err = GrdApi.GrdSetAccessCodes(grdHandle, publicCode, privateRd);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdSetAccessCodes(Handle grdHandle, uint publicCode, uint privateRd, uint privateWr)
    {
      var err = GrdApi.GrdSetAccessCodes(grdHandle, publicCode, privateRd, privateWr);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdSetAccessCodes(Handle grdHandle, uint publicCode, uint privateRd,
      uint privateWr, uint privateMst)
    {
      var err = GrdApi.GrdSetAccessCodes(grdHandle, publicCode, privateRd, privateWr, privateMst);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdLogin(Handle grdHandle, GrdLM loginFlags)
    {
      var err = GrdApi.GrdLogin(grdHandle, loginFlags);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdLogin(Handle grdHandle, int moduleLms, GrdLM loginFlags)
    {
      var err = GrdApi.GrdLogin(grdHandle, moduleLms, loginFlags);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdLogout(Handle grdHandle)
    {
      var err = GrdApi.GrdLogout(grdHandle);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdLogout(Handle grdHandle, int mode)
    {
      var err = GrdApi.GrdLogout(grdHandle, mode);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdSetFindMode(Handle grdHandle, GrdFMR remoteMode, GrdFM flags, uint prog, uint id, uint sn, uint ver, uint mask, GrdDT type, GrdFMM models, GrdFMI interfaces)
    {
      var err = GrdApi.GrdSetFindMode(grdHandle, remoteMode, flags, prog, id, sn, ver, mask, type, models, interfaces);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdFind(Handle grdHandle, GrdF mode, out uint id, out FindInfo findInfo)
    {
      var err = GrdApi.GrdFind(grdHandle, mode, out id, out findInfo);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdCheck(Handle grdHandle)
    {
      var err = GrdApi.GrdCheck(grdHandle);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdSetWorkMode(Handle grdHandle, GrdWM flagsWork)
    {
      var err = GrdApi.GrdSetWorkMode(grdHandle, flagsWork);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, byte[] data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, byte[] data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, int lng, out byte[] data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, lng, out data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, int lng, out byte[] data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, lng, out data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out byte data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out byte data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out short data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out short data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out ushort data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out ushort data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out int data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out int data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out uint data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out uint data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out long data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out long data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdSAM addr, out ulong data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }

    public static void GrdRead(Handle grdHandle, GrdUAM addr, out ulong data)
    {
      var err = GrdApi.GrdRead(grdHandle, addr, out  data);
      if (err != GrdE.OK) throw new GrdException(err);
    }
  }
}
