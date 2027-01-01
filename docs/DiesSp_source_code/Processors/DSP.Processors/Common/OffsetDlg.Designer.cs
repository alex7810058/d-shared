namespace DSP.Processors.Common
{
  partial class OffsetDlg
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
      System.Windows.Forms.Label labelScaleCoef;
      this.numOffset = new System.Windows.Forms.NumericUpDown();
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      labelScaleCoef = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numOffset)).BeginInit();
      this.SuspendLayout();
      // 
      // labelScaleCoef
      // 
      labelScaleCoef.AutoSize = true;
      labelScaleCoef.Location = new System.Drawing.Point(16, 18);
      labelScaleCoef.Name = "labelScaleCoef";
      labelScaleCoef.Size = new System.Drawing.Size(61, 13);
      labelScaleCoef.TabIndex = 0;
      labelScaleCoef.Text = "Смещение";
      // 
      // numOffset
      // 
      this.numOffset.DecimalPlaces = 2;
      this.numOffset.Increment = new decimal(new int[] {
            5,
            0,
            0,
            131072});
      this.numOffset.Location = new System.Drawing.Point(167, 16);
      this.numOffset.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numOffset.Name = "numOffset";
      this.numOffset.Size = new System.Drawing.Size(80, 20);
      this.numOffset.TabIndex = 1;
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 48);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 48);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // OffsetDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 86);
      this.Controls.Add(labelScaleCoef);
      this.Controls.Add(this.numOffset);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "OffsetDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Смещение по Y";
      ((System.ComponentModel.ISupportInitialize)(this.numOffset)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.NumericUpDown numOffset;
    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
  }
}