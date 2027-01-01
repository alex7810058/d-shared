namespace DSP.Visualizers
{
  partial class SignalsForm
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(SignalsForm));
      this.panelMain.SuspendLayout();
      this.panelAcsSeriesList.SuspendLayout();
      this.SuspendLayout();
      // 
      // labelTitle
      // 
      this.labelTitle.Size = new System.Drawing.Size(57, 15);
      this.labelTitle.Text = "Сигналы";
      // 
      // imgColors
      // 
      this.imgColors.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgColors.ImageStream")));
      this.imgColors.Images.SetKeyName(0, "");
      this.imgColors.Images.SetKeyName(1, "");
      this.imgColors.Images.SetKeyName(2, "");
      this.imgColors.Images.SetKeyName(3, "");
      this.imgColors.Images.SetKeyName(4, "");
      // 
      // SignalsForm
      // 
      this.Name = "SignalsForm";
      this.Text = "Сигналы";
      this.panelMain.ResumeLayout(false);
      this.panelAcsSeriesList.ResumeLayout(false);
      this.ResumeLayout(false);

    }

    #endregion
  }
}